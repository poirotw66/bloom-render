/**
 * @license
 * SPDX-License-Identifier: MIT
 *
 * 2–4 portraits + a multi-person viral template → one composed photo.
 */

import { trackControlledTask } from '../../hooks/useTaskActivity';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { TWO_PERSON_MATERIALS } from '../../constants/twoPersonMaterials';
import { multiPersonCards } from '../../constants/multiPersonCards';
import type { ViralTemplateCard } from '../../constants/viralTemplateCards';
import { useLanguage } from '../../contexts/LanguageContext';
import { useSettings } from '../../contexts/SettingsContext';
import { useDemoSampleFiles } from '../../hooks/useDemoSampleInput';
import { formatApiErrorMessage } from '../../services/gemini/shared';
import {
  multiReferenceLimit,
  providerSupportsMultiReference,
} from '../../services/imageProviders/capabilities';
import { MULTI_PERSON_MAX, MULTI_PERSON_MIN } from '../../constants/multiPersonLimits';
import { isAbortError, startRandomProgressTicker } from '../../utils/generationHelpers';
import { useHistoryReplay } from '../../hooks/useHistoryReplay';
import { useStudioDraft } from '../../hooks/useStudioDraft';
import { logger } from '../../utils/logger';
import { pushViralRecent } from '../../utils/viralFavorites';

export type MultiPersonLocationState = {
  templateId?: string;
};

export function useMultiPerson() {
  const { t } = useLanguage();
  const settings = useSettings();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const poseId = searchParams.get('pose') ?? '';
  const poseOptions = TWO_PERSON_MATERIALS;
  const selectedPose = poseOptions.find((item) => item.id === poseId);
  const poseInvalid = Boolean(poseId && !selectedPose);
  const setPoseId = useCallback(
    (id: string) => {
      if (activeRun.current || id === poseId) return;
      setSearchParams((current) => {
        const next = new URLSearchParams(current);
        if (id) next.set('pose', id);
        else next.delete('pose');
        return next;
      });
      setResultUrl(null);
      setError(null);
    },
    [setSearchParams, poseId],
  );
  const templates = multiPersonCards;
  const locationState = location.state as MultiPersonLocationState | null;
  const initialFromNav = locationState?.templateId;

  const [files, setFiles] = useState<File[]>([]);
  const [previewUrls, setPreviewUrls] = useState<string[]>([]);
  const [templateId, setTemplateIdState] = useState<string>(() => {
    if (initialFromNav && templates.some((x) => x.id === initialFromNav)) {
      return initialFromNav;
    }
    return templates.find((x) => x.id === 'couple-portrait')?.id ?? templates[0]?.id ?? '';
  });

  useEffect(() => {
    if (!initialFromNav) return;
    if (templates.some((x) => x.id === initialFromNav)) {
      setTemplateIdState(initialFromNav);
    }
    navigate(
      { pathname: location.pathname, search: location.search },
      { replace: true, state: null },
    );
    try {
      window.scrollTo(0, 0);
    } catch {
      /* jsdom */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- consume nav state once
  }, []);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [versions, setVersions] = useState<string[]>([]);
  const [activeVersion, setActiveVersion] = useState(0);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [cancelled, setCancelled] = useState(false);
  const activeRun = useRef<{ controller: AbortController; stop: () => void } | null>(null);
  const MAX_VERSIONS = 4;

  useEffect(
    () => () => {
      const run = activeRun.current;
      activeRun.current = null;
      run?.controller.abort();
      run?.stop();
    },
    [],
  );

  const cancel = useCallback(() => {
    const run = activeRun.current;
    if (!run) return;
    activeRun.current = null;
    run.controller.abort();
    run.stop();
    setLoading(false);
    setCancelled(true);
  }, []);

  useEffect(() => {
    cancel();
    setResultUrl(null);
    setVersions([]);
    setActiveVersion(0);
    setError(null);
    setCancelled(false);
  }, [poseId, cancel]);

  const clearResults = useCallback(() => {
    setResultUrl(null);
    setVersions([]);
    setActiveVersion(0);
    setError(null);
    setCancelled(false);
    setProgress(0);
  }, []);

  useDemoSampleFiles('multi-person', setFiles, 2);
  useStudioDraft('multi-person', { templateId, poseId }, files, !settings.isDemoMode);
  useHistoryReplay(({ type, options, sourceBlob, draftFiles, references }) => {
    if (type !== 'multi-person') return;
    if (draftFiles) setFiles(draftFiles);
    else if (sourceBlob)
      setFiles(
        [
          sourceBlob,
          ...(references ?? []).filter((r) => r.role === 'person').map((r) => r.blob),
        ].map((b, i) => new File([b], 'person-' + i + '.png', { type: b.type })),
      );
    const id = options?.templateId;
    if (typeof id === 'string' && templates.some((t) => t.id === id)) setTemplateIdState(id);
    const pose = options?.poseId;
    if (typeof pose === 'string' && poseOptions.some((item) => item.id === pose))
      queueMicrotask(() => setPoseId(pose));
  });

  useEffect(() => {
    const urls = files.map((f) => URL.createObjectURL(f));
    setPreviewUrls(urls);
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, [files]);

  const selectedTemplate: ViralTemplateCard | undefined = templates.find(
    (card) => card.id === templateId,
  );

  const providerOk = providerSupportsMultiReference(settings.imageProvider);
  const hasApiKey = settings.isDemoMode || Boolean(settings.effectiveApiKey.trim());
  const providerMax = multiReferenceLimit(settings.imageProvider);

  const addFiles = useCallback(
    (incoming: File[]) => {
      if (activeRun.current) return;
      const capacity = Math.max(0, (selectedPose ? 2 : MULTI_PERSON_MAX) - files.length);
      const accepted = incoming.filter((file) => file.type.startsWith('image/')).slice(0, capacity);
      if (!accepted.length) return;
      clearResults();
      setFiles((prev) => [...prev, ...accepted]);
    },
    [selectedPose, files.length, clearResults],
  );

  const replaceAt = useCallback(
    (index: number, file: File) => {
      if (activeRun.current || !files[index] || !file.type.startsWith('image/')) return;
      clearResults();
      setFiles((prev) => prev.map((current, i) => (i === index ? file : current)));
    },
    [files, clearResults],
  );

  const removeAt = useCallback(
    (index: number) => {
      if (activeRun.current || !files[index]) return;
      clearResults();
      setFiles((prev) => prev.filter((_, i) => i !== index));
    },
    [files, clearResults],
  );

  const move = useCallback(
    (index: number, dir: -1 | 1) => {
      const target = index + dir;
      if (activeRun.current || !files[index] || target < 0 || target >= files.length) return;
      clearResults();
      setFiles((prev) => {
        const next = [...prev];
        [next[index], next[target]] = [next[target], next[index]];
        return next;
      });
    },
    [files, clearResults],
  );

  const setTemplateId = useCallback(
    (id: string) => {
      if (
        activeRun.current ||
        id === templateId ||
        !templates.some((template) => template.id === id)
      )
        return;
      clearResults();
      setTemplateIdState(id);
    },
    [templateId, templates, clearResults],
  );

  const providerLimitExceeded =
    providerMax != null && files.length + (selectedPose ? 1 : 0) > providerMax;

  const generate = useCallback(
    async (versionIndex = 0) => {
      if (activeRun.current) return;
      if (poseInvalid || (selectedPose && files.length !== 2)) {
        setError(
          '雙人姿勢需要剛好兩張人物照，或清除姿勢選擇。 / A two-person pose requires exactly two portraits, or clear the pose selection.',
        );
        return;
      }
      if (!providerOk) {
        setError(t('multi_person.error_provider'));
        return;
      }
      if (files.length < MULTI_PERSON_MIN || files.length > MULTI_PERSON_MAX) {
        setError(
          t('multi_person.error_count', {
            min: String(MULTI_PERSON_MIN),
            max: String(MULTI_PERSON_MAX),
          }),
        );
        return;
      }
      if (!selectedTemplate) {
        setError(t('multi_person.error_need_template'));
        return;
      }
      if (!settings.isDemoMode && !settings.effectiveApiKey) {
        setError(t('multi_person.error_need_key'));
        return;
      }
      if (providerMax != null && files.length + (selectedPose ? 1 : 0) > providerMax) {
        setError(t('multi_person.error_provider_limit', { max: String(providerMax) }));
        return;
      }

      setLoading(true);
      setError(null);
      setCancelled(false);
      setProgress(0);
      const run: { controller: AbortController; stop: () => void } = {
        controller: new AbortController(),
        stop: () => undefined,
      };
      activeRun.current = run;
      const job = trackControlledTask('multi_person.title_part1', 1, run.controller.signal, cancel);
      let done = 0;
      run.stop = startRandomProgressTicker((value) => {
        if (activeRun.current === run) setProgress(value);
      });

      try {
        pushViralRecent(selectedTemplate.id);
        const [{ loadViralTemplate }, { buildMultiPersonPromptFromTemplate }] = await Promise.all([
          import('../../utils/applyViralTemplate'),
          import('../../utils/multiPersonPrompt'),
        ]);
        if (activeRun.current !== run || run.controller.signal.aborted) return;
        const full = await loadViralTemplate(selectedTemplate.id);
        if (activeRun.current !== run || run.controller.signal.aborted) return;
        if (!full) {
          setError(t('multi_person.error_need_template'));
          return;
        }
        let prompt = buildMultiPersonPromptFromTemplate(full, files.length);
        let images = files;
        if (selectedPose) {
          const [{ materialFile }, { getMaterialPrompt }] = await Promise.all([
            import('../../utils/materialFile'),
            import('../../constants/poseMetadata.mjs'),
          ]);
          if (activeRun.current !== run || run.controller.signal.aborted) return;
          const poseFile = await materialFile(selectedPose, run.controller.signal);
          if (activeRun.current !== run || run.controller.signal.aborted) return;
          images = [...files, poseFile];
          prompt += `\nImages 1 and 2 are the only identity portraits. Image 3 is a two-person pose reference, not another person to reproduce. Match portrait 1 to the leftmost reference figure and portrait 2 to the rightmost reference figure. If the figures overlap at the same horizontal position, map portrait 1 to the frontmost figure and portrait 2 to the figure behind. Keep exactly two people and preserve both identities independently. Transfer only the pose, relative positions, contact and balance; do not copy the mannequins, uniforms or background. The selected pose overrides any conflicting template pose or variation. ${getMaterialPrompt(selectedPose)}`;
        }
        if (versionIndex > 0) {
          prompt += selectedPose
            ? `\nVariation ${versionIndex + 1}: adjust lighting only; preserve both identities and the selected pose unchanged.`
            : `\nVariation ${versionIndex + 1}: adjust seating and lighting slightly while keeping every identity unchanged.`;
        }
        const { runImageGeneration } = await import('../../services/gemini/runImageGeneration');
        if (activeRun.current !== run || run.controller.signal.aborted) return;
        const url = await runImageGeneration({
          prompt,
          images,
          settings: {
            apiKey: settings.effectiveApiKey,
            model: settings.effectiveModel,
            provider: settings.imageProvider,
            abortSignal: run.controller.signal,
          },
          aspectRatio: full.aspectRatio,
          includeImageConfig: true,
          context: 'multi-person',
          viralTemplateId: full.id,
        });
        if (activeRun.current !== run || run.controller.signal.aborted) return;
        done = 1;
        setResultUrl(url);
        void import('../../hooks/useHistory')
          .then(({ addToHistory }) =>
            addToHistory(
              'multi-person',
              url,
              {
                provider: settings.imageProvider,
                model: settings.effectiveModel,
                templateId: full.id,
                poseId: selectedPose?.id,
                fileCount: files.length,
                variationIndex: versionIndex,
              },
              files[0],
              images.slice(1).map((file, i) => ({
                blob: file,
                name: file.name,
                role: i + 1 < files.length ? 'person' : 'pose',
              })),
            ),
          )
          .catch((e) => logger.error('History unavailable', e));
        setVersions((prev) => {
          const next = versionIndex === 0 ? [url] : [...prev, url].slice(-MAX_VERSIONS);
          setActiveVersion(next.length - 1);
          return next;
        });
        setProgress(100);
      } catch (err) {
        if (activeRun.current === run && !isAbortError(err)) {
          logger.error('Multi-person generation failed', err);
          setError(formatApiErrorMessage(err, t, 'multi_person'));
        }
      } finally {
        job.finish(done);
        run.stop();
        if (activeRun.current === run) {
          activeRun.current = null;
          setLoading(false);
        }
      }
    },
    [
      cancel,
      files,
      providerMax,
      providerOk,
      selectedTemplate,
      selectedPose,
      poseInvalid,
      settings,
      t,
    ],
  );

  const regenerate = useCallback(() => {
    if (activeRun.current || versions.length >= MAX_VERSIONS) return;
    void generate(versions.length);
  }, [generate, versions.length]);

  const selectVersion = useCallback(
    (index: number) => {
      if (activeRun.current) return;
      const url = versions[index];
      if (!url) return;
      setActiveVersion(index);
      setResultUrl(url);
    },
    [versions],
  );

  return {
    templates,
    poseOptions,
    poseId,
    setPoseId,
    selectedPose,
    poseInvalid,
    files,
    previewUrls,
    templateId,
    setTemplateId,
    selectedTemplate,
    resultUrl,
    versions,
    activeVersion,
    loading,
    progress,
    error,
    cancelled,
    cancel,
    providerOk,
    hasApiKey,
    providerLimitExceeded,
    min: MULTI_PERSON_MIN,
    max: selectedPose ? 2 : MULTI_PERSON_MAX,
    addFiles,
    replaceAt,
    removeAt,
    move,
    generate: () => void generate(0),
    regenerate,
    selectVersion,
    canGenerate:
      providerOk &&
      hasApiKey &&
      !providerLimitExceeded &&
      files.length >= MULTI_PERSON_MIN &&
      files.length <= MULTI_PERSON_MAX &&
      Boolean(selectedTemplate) &&
      !poseInvalid &&
      (!selectedPose || files.length === 2) &&
      !loading,
    canRegenerate:
      providerOk &&
      hasApiKey &&
      !providerLimitExceeded &&
      !poseInvalid &&
      (!selectedPose || files.length === 2) &&
      Boolean(resultUrl) &&
      versions.length < MAX_VERSIONS &&
      !loading,
  };
}
