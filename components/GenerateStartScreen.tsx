/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { useTaskActivity } from '../hooks/useTaskActivity';
import GenerationPresets from './GenerationPresets';
import ContinueWithImage from './ContinueWithImage';
import React, { Suspense, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ChevronDownIcon, UploadIcon, MagicWandIcon, DownloadIcon, EditIcon } from './icons';
import { generateImageFromText } from '../services/geminiService';
import { buildGeneratePrompt } from '../services/gemini/generate';
import { TRYON_MATERIALS, type TryOnMaterial } from '../constants/tryOnMaterials';
import { getMaterialPrompt } from '../constants/poseMetadata.mjs';
import { materialFile } from '../utils/materialFile';
import { parseMaterialBasketTransfer, validateMaterialBasketIds } from '../utils/materialBasket';
import { publicAssetUrl } from '../utils/publicAsset';
import type { HistoryReference } from '../types/tryOnRecipe';
import { formatApiErrorMessage } from '../services/gemini/shared';
import { logger } from '../utils/logger';
import { dataURLtoFile } from '../utils/fileUtils';
import { allFailedError } from '../utils/generationHelpers';
import { buildHistoryOptions } from '../utils/historyOptions';
import { useGenerationFailures, type IndexedGenerationTask } from '../hooks/useGenerationFailures';
import { useGenerationAttempt } from '../hooks/useGenerationAttempt';
import { useHistory } from '../hooks/useHistory';
import { fileFromSourceUrl, useHistoryReplay } from '../hooks/useHistoryReplay';
import ApiKeyNotice from './ApiKeyNotice';
import CostEstimateBadge from './CostEstimateBadge';
import DemoModeBanner from './DemoModeBanner';
import GenerationResults from './GenerationResults';
import { isSupportedModel, MODEL_LABEL_KEYS } from '../constants/models';
import { keyForModel, modelCatalog, providerOf } from '../utils/modelCatalog';
import { lookupImagePriceUsd } from '../constants/imagePricing';
import { useStudioDraft } from '../hooks/useStudioDraft';
const CharacterProfiles = React.lazy(() => import('./CharacterProfiles'));
const PromptAssistant = React.lazy(() => import('./PromptAssistant'));
import BloomFlowerLoader from './BloomFlowerLoader';
import { ErrorDisplay } from './ErrorDisplay';
import SavedPromptsBar from './SavedPromptsBar';
import ExampleShowcase from './ExampleShowcase';
import ViralTemplateBanner from './ViralTemplateBanner';
const ViralTemplatesSection = React.lazy(() => import('./ViralTemplatesSection'));
import GenerationFailureNotice from './GenerationFailureNotice';
import ProgressIndicator from './ProgressIndicator';
import StartScreenIntro from './StartScreenIntro';
import { themeStyles } from './startScreenStyles';
import type { StartScreenProps } from './StartScreen';
import { useLanguage } from '../contexts/LanguageContext';
import { useSettings } from '../contexts/SettingsContext';
import { useTheme } from '../contexts/ThemeContext';
import { useImageInput } from '../hooks/useImageInput';
import type { GenerateGalleryLocationState } from '../utils/applyPromptGalleryPreset';
import {
  UI_BTN_GHOST,
  UI_BTN_PRIMARY,
  UI_BTN_SECONDARY,
  UI_CARD,
  UI_FILE_PICKER,
  UI_INPUT,
  UI_LABEL_HINT,
  UI_PAGE,
  getPageSurface,
} from '../utils/uiClasses';

/** One model's outcome in a side-by-side comparison run. */
interface CompareSlotResult {
  model: string;
  url: string;
  /** Wall-clock ms around the API call only; see start.compare_timing_caveat. */
  elapsedMs: number;
  slotIndex: number;
}

/** Shared shape for the aspect-ratio / image-count segmented controls. */
const OPTION_BTN =
  'min-h-11 px-3 py-2 rounded-lg text-sm font-medium transition-colors duration-200 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-gray-800 disabled:cursor-not-allowed disabled:opacity-50';

const GenerateStartScreen: React.FC<Omit<StartScreenProps, 'tab'> & { active?: boolean }> = ({
  onImageSelected,
  active = true,
}) => {
  const { t, language } = useLanguage();
  const zh = language === 'zh-TW';
  const roleLabels = zh
    ? { clothing: '服裝', pose: '姿勢', expression: '表情', scene: '場景', lighting: '光線' }
    : {
        clothing: 'Clothing',
        pose: 'Pose',
        expression: 'Expression',
        scene: 'Scene',
        lighting: 'Lighting',
      };
  const settings = useSettings();
  const { theme } = useTheme();
  const { addToHistory } = useHistory({ writeOnly: true });
  const location = useLocation();
  const routerNavigate = useNavigate();
  const s = themeStyles[theme];
  const galleryPreset = (location.state as GenerateGalleryLocationState | null)?.galleryPreset;
  const [viralTemplateId] = useState(() => galleryPreset?.viralTemplateId);
  const [generationPrompt, setGenerationPrompt] = useState(() => galleryPreset?.prompt ?? '');
  const [aspectRatio, setAspectRatio] = useState<'1:1' | '3:4' | '4:3' | '16:9' | '9:16'>(
    () => galleryPreset?.aspectRatio ?? '1:1',
  );
  const [numberOfImages, setNumberOfImages] = useState<number>(() => galleryPreset?.quantity ?? 1);
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    if (!galleryPreset) return;
    const nextState = { ...location.state };
    delete nextState.galleryPreset;
    routerNavigate(location.pathname, {
      replace: true,
      state: Object.keys(nextState).length ? nextState : null,
    });
    try {
      window.scrollTo(0, 0);
    } catch {
      /* jsdom */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- consume gallery state once on mount
  }, []);

  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [generatedImages, setGeneratedImages] = useState<string[]>([]);
  const generationRun = useGenerationFailures();
  const generationAttempts = useGenerationAttempt();
  const generationTaskRef = useRef<IndexedGenerationTask<{ index: number; url: string }> | null>(
    null,
  );
  const generatedSlotsRef = useRef<Array<{ index: number; url: string }>>([]);
  const [{ referenceFile, characterReference }, setReference] = useState<{
    referenceFile: File | null;
    characterReference: boolean;
  }>({ referenceFile: null, characterReference: false });
  const setReferenceFile = (file: File | null, character = false) =>
    setReference({ referenceFile: file, characterReference: !!file && character });
  const [toolsOpen, setToolsOpen] = useState(false);
  const [referenceUrl, setReferenceUrl] = useState<string | null>(null);
  const [materialReferences, setMaterialReferences] = useState<
    Array<{ material: TryOnMaterial; file: File }>
  >([]);
  const [referencesLoading, setReferencesLoading] = useState(false);
  const [basketReady, setBasketReady] = useState(false);
  const referenceLoad = useRef<AbortController | null>(null);

  // Both generation modes capture the same ordered files and their role hints for retries.
  const capturedMaterials = [...materialReferences];
  const capturedReference = referenceFile;
  const images = [
    ...(capturedReference ? [capturedReference] : []),
    ...capturedMaterials.map((reference) => reference.file),
  ];
  const referenceHints =
    characterReference || capturedMaterials.length
      ? [
          ...(capturedReference
            ? [
                characterReference
                  ? 'Character sheet: preserve identity and distinguishing features across views. Render a single subject, not a collage.'
                  : 'Uploaded reference: visual inspiration for style, lighting, composition and atmosphere.',
              ]
            : []),
          ...capturedMaterials.map(
            ({ material }) => `${material.role}: ${getMaterialPrompt(material)}`,
          ),
        ]
      : undefined;
  const references: HistoryReference[] = capturedMaterials.map(({ material, file }) => ({
    role: material.role,
    blob: file,
    name: file.name,
    materialId: material.id,
  }));
  useStudioDraft(
    'generate',
    { prompt: generationPrompt, aspectRatio, numberOfImages, characterReference },
    referenceFile ? [referenceFile] : [],
    active && !settings.isDemoMode && !referencesLoading && !isGenerating,
    references,
  );
  useHistoryReplay((payload) => {
    if (payload.type !== 'generate') return;
    const controller = new AbortController();
    referenceLoad.current?.abort();
    referenceLoad.current = controller;
    setReferencesLoading(true);
    const opts = payload.options ?? {};
    const restore = async () => {
      const references = payload.references ?? [];
      if (!Array.isArray(references) || references.length > 9)
        throw new Error('error.invalid_request');
      const restored = references.map((reference) => {
        const material = TRYON_MATERIALS.find(
          (item) => item.id === reference.materialId && item.role === reference.role,
        );
        if (!material || !(reference.blob instanceof Blob) || typeof reference.name !== 'string')
          throw new Error('error.invalid_request');
        return {
          material,
          file: new File([reference.blob], reference.name, { type: reference.blob.type }),
        };
      });
      const restoredIds = restored.map(({ material }) => material.id);
      if (
        !validateMaterialBasketIds(restoredIds) ||
        (opts.materialIds !== undefined &&
          (!validateMaterialBasketIds(opts.materialIds) ||
            JSON.stringify(opts.materialIds) !== JSON.stringify(restoredIds)))
      ) {
        throw new Error('error.invalid_request');
      }
      const uploaded =
        payload.sourceBlob instanceof Blob
          ? new File([payload.sourceBlob], 'generate-reference.png', {
              type: payload.sourceBlob.type,
            })
          : payload.sourceUrl
            ? await fileFromSourceUrl(payload.sourceUrl, 'generate-reference.png')
            : null;
      if (controller.signal.aborted) return;
      if (typeof opts.prompt === 'string') setGenerationPrompt(opts.prompt);
      if (['1:1', '3:4', '4:3', '16:9', '9:16'].includes(opts.aspectRatio as string))
        setAspectRatio(opts.aspectRatio as typeof aspectRatio);
      if (typeof opts.numberOfImages === 'number') setNumberOfImages(opts.numberOfImages);
      setReferenceFile(uploaded, opts.characterReference === true);
      setMaterialReferences(restored);
      if (uploaded || restored.length) setSettingsOpen(true);
    };
    void restore()
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setError(formatApiErrorMessage(cause, t));
      })
      .finally(() => {
        if (!controller.signal.aborted) setReferencesLoading(false);
      });
  });

  useEffect(() => {
    if (!active) return;
    const ids = parseMaterialBasketTransfer(location.state);
    if (!ids) {
      if (
        location.state &&
        typeof location.state === 'object' &&
        'materialBasket' in location.state
      )
        setError(t('error.invalid_request'));
      return;
    }
    const controller = new AbortController();
    referenceLoad.current?.abort();
    referenceLoad.current = controller;
    setReferencesLoading(true);
    setError(null);
    void Promise.all(
      ids.map(async (id) => {
        const material = TRYON_MATERIALS.find((item) => item.id === id)!;
        return { material, file: await materialFile(material, controller.signal) };
      }),
    )
      .then((references) => {
        if (controller.signal.aborted) return;
        setMaterialReferences(references);
        setBasketReady(true);
        setSettingsOpen(true);
        setGenerationPrompt((current) =>
          current.trim()
            ? current
            : references.map(({ material }) => getMaterialPrompt(material)).join('\n'),
        );
        setReferencesLoading(false);
        const nextState = { ...location.state };
        delete nextState.materialBasket;
        routerNavigate(location.pathname + location.search, {
          replace: true,
          state: Object.keys(nextState).length ? nextState : null,
        });
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setError(formatApiErrorMessage(cause, t));
          setReferencesLoading(false);
        }
      });
    return () => controller.abort();
  }, [active, location.key, location.pathname, location.search, location.state, routerNavigate, t]);

  useEffect(() => () => referenceLoad.current?.abort(), []);

  useEffect(() => {
    if (!referenceFile) {
      setReferenceUrl(null);
      return;
    }
    const url = URL.createObjectURL(referenceFile);
    setReferenceUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [referenceFile]);

  // Comparison is a separate, opt-in run rather than a mode baked into
  // handleGenerateClick: a visitor who never touches the toggle must keep
  // paying for exactly one API call, byte-for-byte the same as before this
  // feature existed.
  const [compareRequested, setCompareEnabled] = useState<string | null>(null);
  const [compareModel, setCompareModel] = useState<string | null>(null);
  const [compareResults, setCompareResults] = useState<CompareSlotResult[]>([]);
  const [compareRunModels, setCompareRunModels] = useState<string[]>([]);
  const compareRun = useGenerationFailures();
  const compareAttempts = useGenerationAttempt();
  const compareTaskRef = useRef<IndexedGenerationTask<CompareSlotResult> | null>(null);
  const cancelGenerationRun = generationRun.cancel;
  const cancelComparisonRun = compareRun.cancel;

  const modelLabel = (model: string) =>
    isSupportedModel(model) ? t(MODEL_LABEL_KEYS[model]) : providerOf(model) + ' / ' + model;
  const otherModels = modelCatalog.filter(
    (model) =>
      model !== settings.effectiveModel &&
      (providerOf(model) === settings.imageProvider || !!keyForModel(settings, model)?.trim()),
  );
  const defaultComparison = otherModels.find(
    (model) => providerOf(model) === settings.imageProvider,
  );
  const canCompare = !settings.isDemoMode && !!defaultComparison;
  const compareEnabled = canCompare && compareRequested === settings.effectiveModel;
  const effectiveCompareModel =
    compareModel && otherModels.includes(compareModel) ? compareModel : (defaultComparison ?? '');
  const priceA = lookupImagePriceUsd(settings.effectiveModel);
  const priceB = lookupImagePriceUsd(effectiveCompareModel);

  // Only one of the two flows can occupy the button at a time, but flipping
  // the toggle mid-request must not silently swap which flow "isGenerating"
  // is guarding — so anything that can start a new run checks both.
  const { select, validating } = useImageInput(setReferenceFile, setError);
  const anyRunning =
    validating ||
    referencesLoading ||
    isGenerating ||
    generationRun.isRunning ||
    compareRun.isRunning;
  const busy =
    validating ||
    referencesLoading ||
    (compareEnabled ? compareRun.isRunning : isGenerating || generationRun.isRunning);

  const handleReferenceFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    void select(file);
  };

  const handleGenerateClick = async () => {
    if (anyRunning) return;
    if (!generationPrompt.trim()) {
      setError(t('start.error_no_prompt'));
      return;
    }

    const attempt = generationAttempts.begin();
    if (!attempt.isCurrent()) return;
    setIsGenerating(true);
    setBasketReady(false);
    setError(null);
    setGeneratedImages([]);
    generatedSlotsRef.current = [];
    generationRun.reset();

    // Capture this run's inputs so retrying a failed slot uses the same prompt,
    // reference and provider even if settings change while results are visible.
    const serviceSettings = settings.toServiceSettings();
    const historyOptions = buildHistoryOptions('generate', serviceSettings, {
      prompt: generationPrompt,
      aspectRatio,
      numberOfImages,
      hasReference: images.length > 0,
      characterReference,
      resolvedPrompt: buildGeneratePrompt(generationPrompt, images.length > 0, referenceHints),
      materialIds: capturedMaterials.map(({ material }) => material.id),
    });
    const task: IndexedGenerationTask<{ index: number; url: string }> = async (index, signal) => {
      const [url] = await generateImageFromText(
        generationPrompt,
        aspectRatio,
        1,
        { ...serviceSettings, abortSignal: signal },
        images,
        { viralTemplateId, referenceHints },
      );
      if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
      await addToHistory(
        'generate',
        url,
        { ...historyOptions, variationIndex: index },
        capturedReference,
        references,
      );
      return { index, url };
    };
    generationTaskRef.current = task;

    try {
      const { results, failures, cancelled } = await generationRun.runBatch(numberOfImages, task);
      if (cancelled || !attempt.isCurrent()) return;
      if (results.length === 0) throw allFailedError(failures);

      generatedSlotsRef.current = results;
      if (numberOfImages === 1) {
        const newFile = dataURLtoFile(results[0].url, `generated-${Date.now()}.png`);
        onImageSelected(newFile);
      } else {
        // Keep partial batches here, including one success, so missing slots can be retried.
        setGeneratedImages(results.map(({ url }) => url));
      }
    } catch (err) {
      if (!attempt.isCurrent()) return;
      setError(formatApiErrorMessage(err, t, 'generation'));
      logger.error('Text-to-image generation failed:', err);
    } finally {
      if (attempt.isCurrent()) setIsGenerating(false);
      generationAttempts.finish(attempt);
    }
  };

  const handleGenerationRetryFailed = async () => {
    if (!generationTaskRef.current || anyRunning) return;
    setError(null);
    const attempt = generationAttempts.begin();
    if (!attempt.isCurrent()) return;
    try {
      const { results, cancelled } = await generationRun.retryFailed(generationTaskRef.current);
      if (cancelled || !attempt.isCurrent() || results.length === 0) return;
      const slots = [...generatedSlotsRef.current, ...results].sort((a, b) => a.index - b.index);
      generatedSlotsRef.current = slots;
      setGeneratedImages(slots.map(({ url }) => url));
    } catch (err) {
      if (!attempt.isCurrent()) return;
      setError(formatApiErrorMessage(err, t, 'generation'));
      logger.error('Text-to-image retry failed:', err);
    } finally {
      generationAttempts.finish(attempt);
    }
  };

  const handleGenerationReset = () => {
    generationAttempts.cancel();
    setIsGenerating(false);
    setGeneratedImages([]);
    generatedSlotsRef.current = [];
    generationTaskRef.current = null;
    generationRun.reset();
  };

  const handleCompareGenerateClick = async () => {
    if (!generationPrompt.trim()) {
      setError(t('start.error_no_prompt'));
      return;
    }

    if (anyRunning) return;
    const attempt = compareAttempts.begin();
    if (!attempt.isCurrent()) return;
    const modelsToRun: string[] = [settings.effectiveModel, effectiveCompareModel];
    const capturedPrompt = generationPrompt;
    const capturedAspectRatio = aspectRatio;
    const capturedKeys = modelsToRun.map((model) => keyForModel(settings, model));
    const task: IndexedGenerationTask<CompareSlotResult> = async (slotIndex, signal) => {
      const start = performance.now();
      const model = modelsToRun[slotIndex];
      const [url] = await generateImageFromText(
        capturedPrompt,
        capturedAspectRatio,
        1,
        {
          provider: providerOf(model),
          apiKey: capturedKeys[slotIndex],
          model,
          abortSignal: signal,
        },
        images,
        { referenceHints },
      );
      if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
      await addToHistory(
        'generate',
        url,
        buildHistoryOptions(
          'generate',
          { imageProvider: providerOf(model), model },
          {
            prompt: capturedPrompt,
            resolvedPrompt: buildGeneratePrompt(capturedPrompt, images.length > 0, referenceHints),
            materialIds: capturedMaterials.map(({ material }) => material.id),
            aspectRatio: capturedAspectRatio,
            numberOfImages: 1,
            hasReference: images.length > 0,
            characterReference,
            compare: true,
            slotIndex,
          },
        ),
        capturedReference,
        references,
      );
      return { model, url, elapsedMs: performance.now() - start, slotIndex };
    };
    compareTaskRef.current = task;
    setCompareRunModels(modelsToRun);
    setError(null);
    setCompareResults([]);

    try {
      const { results, failures, cancelled } = await compareRun.runBatch(2, task);
      if (cancelled || !attempt.isCurrent()) return;

      // Both models failing almost always shares one cause (bad key, blocked
      // prompt); fall back to the same single-error banner the plain flow
      // uses instead of a comparison grid with nothing successful to show.
      if (results.length === 0) {
        throw allFailedError(failures);
      }
      setCompareResults(results);
    } catch (err) {
      if (!attempt.isCurrent()) return;
      setError(formatApiErrorMessage(err, t, 'generation'));
      logger.error('Model comparison generation failed:', err);
    } finally {
      compareAttempts.finish(attempt);
    }
  };

  const handleCompareRetryFailed = async () => {
    if (!compareTaskRef.current) return;
    const attempt = compareAttempts.begin();
    if (!attempt.isCurrent()) return;
    try {
      const { results: recovered, cancelled } = await compareRun.retryFailed(
        compareTaskRef.current,
      );
      if (cancelled || !attempt.isCurrent() || recovered.length === 0) return;
      setCompareResults((prev) => [...prev, ...recovered]);
    } catch (err) {
      if (!attempt.isCurrent()) return;
      setError(formatApiErrorMessage(err, t, 'generation'));
      logger.error('Model comparison retry failed:', err);
    } finally {
      compareAttempts.finish(attempt);
    }
  };

  const handleCompareCancel = () => {
    compareAttempts.cancel();
    compareRun.cancel();
  };

  const handleCompareReset = () => {
    compareAttempts.cancel();
    setCompareResults([]);
    setCompareRunModels([]);
    compareTaskRef.current = null;
    compareRun.reset();
  };

  const handleCompareSelect = (url: string, slotIndex: number) => {
    const newFile = dataURLtoFile(url, `generated-compare-${Date.now()}-${slotIndex}.png`);
    onImageSelected(newFile);
  };

  const handleCompareDownload = (url: string, model: string) => {
    const link = document.createElement('a');
    link.href = url;
    link.download = `generated-${model.replaceAll('/', '-')}-${Date.now()}.png`;
    link.click();
  };

  useEffect(() => {
    if (active) return;
    referenceLoad.current?.abort();
    setReferencesLoading(false);
    generationAttempts.cancel();
    cancelGenerationRun();
    compareAttempts.cancel();
    cancelComparisonRun();
    setIsGenerating(false);
  }, [active, generationAttempts, cancelGenerationRun, compareAttempts, cancelComparisonRun]);

  const cancelGeneration = () => {
    generationAttempts.cancel();
    generationRun.cancel();
    setIsGenerating(false);
  };
  useTaskActivity(
    'history.type.generate',
    generationRun,
    cancelGeneration,
    handleGenerationRetryFailed,
  );
  useTaskActivity(
    'history.type.generate',
    compareRun,
    handleCompareCancel,
    handleCompareRetryFailed,
  );
  if (!active) return null;
  const referenceCount = materialReferences.length + Number(Boolean(referenceFile));
  const outputSummary = compareEnabled
    ? t('start.generate_compare_summary')
    : t(numberOfImages === 1 ? 'start.generate_count_one' : 'start.generate_count_many', {
        count: numberOfImages,
      });
  return (
    <div className={`${UI_PAGE} ${getPageSurface(theme)}`}>
      <div className="flex flex-col items-center gap-8 max-[640px]:gap-3 animate-fade-in">
        <StartScreenIntro />
        {generationRun.isRunning && (
          <div className="text-center">
            <button type="button" className={UI_BTN_SECONDARY} onClick={cancelGeneration}>
              {t('generation.cancel')}
            </button>
            <p className="text-xs theme-ink-muted">{t('generation.cancel_hint')}</p>
          </div>
        )}
        {basketReady && generatedImages.length > 0 && (
          <p role="status" className="text-sm theme-ink-muted max-w-2xl">
            {zh
              ? '素材已備妥。選擇「生成新圖片」即可使用，先前成品仍保留在此。'
              : 'Your materials are ready. Choose Generate New Images to use them; your current results remain available.'}
          </p>
        )}
        {generatedImages.length > 0 ? (
          <GenerationResults
            generatedImages={generatedImages}
            referenceUrl={referenceUrl}
            generationRun={generationRun}
            handleGenerationRetryFailed={handleGenerationRetryFailed}
            handleGenerationReset={handleGenerationReset}
            onImageSelected={onImageSelected}
          />
        ) : compareEnabled && (compareRun.isRunning || compareResults.length > 0) ? (
          <div
            className={`flex flex-col items-center gap-6 w-full max-w-4xl animate-fade-in bg-gray-800/40 p-6 rounded-2xl border ${s.borderCard}`}
          >
            <h3 className="text-xl font-bold text-white">{t('start.compare_results_title')}</h3>

            {compareRun.isRunning ? (
              <ProgressIndicator
                statusMessages={['start.compare_generating']}
                onCancel={handleCompareCancel}
              />
            ) : (
              <>
                <GenerationFailureNotice
                  failures={compareRun.failures}
                  requestedCount={compareRun.requestedCount}
                  succeededCount={compareRun.succeededCount}
                  isRetrying={compareRun.isRetrying}
                  onRetry={handleCompareRetryFailed}
                  context="generation"
                  className="w-full"
                />

                <p className="text-sm text-gray-300 -mt-2">{t('start.compare_timing_caveat')}</p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full">
                  {compareRunModels.map((model, slotIndex) => {
                    const result = compareResults.find((r) => r.slotIndex === slotIndex);
                    const estimate = lookupImagePriceUsd(model);
                    const failure = compareRun.failures.find((f) => f.index === slotIndex);
                    return (
                      <article
                        key={slotIndex}
                        className={`flex flex-col rounded-xl overflow-hidden border transition-colors duration-200 bg-gray-900 ${
                          theme === 'newyear'
                            ? 'border-red-900/40'
                            : theme === 'bloom'
                              ? 'brand-border-soft'
                              : 'border-slate-700'
                        }`}
                      >
                        <div className="p-3 flex items-center justify-between gap-2 border-gray-700/50">
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-gray-100 break-words">
                              {modelLabel(model)}
                            </p>
                            <p className="text-xs text-gray-300">
                              {isSupportedModel(model) ? 'Gemini · ' : ''}
                              {estimate === undefined
                                ? zh
                                  ? '價格未知'
                                  : 'Price unknown'
                                : '≈ $' + estimate.toFixed(4)}
                            </p>
                          </div>
                          {result && (
                            <span className="text-sm text-gray-300 shrink-0">
                              {t('start.compare_elapsed', {
                                seconds: (result.elapsedMs / 1000).toFixed(1),
                              })}
                            </span>
                          )}
                        </div>
                        {result ? (
                          <>
                            <div className="aspect-square flex items-center justify-center bg-gray-950 p-3">
                              <img
                                src={result.url}
                                className="max-w-full max-h-full w-auto h-auto object-contain"
                                alt={t('start.compare_result_alt', {
                                  model: modelLabel(model),
                                  prompt: generationPrompt,
                                })}
                              />
                            </div>
                            <div className="p-3 flex flex-wrap items-center justify-end gap-2">
                              <ContinueWithImage image={result.url} />
                              <button
                                type="button"
                                onClick={() => handleCompareSelect(result.url, slotIndex)}
                                className={UI_BTN_PRIMARY}
                                aria-label={`${t('start.edit_this')} — ${modelLabel(model)}`}
                              >
                                <EditIcon className="w-4 h-4" />
                                {t('start.edit_this')}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleCompareDownload(result.url, model)}
                                className={UI_BTN_SECONDARY}
                                aria-label={`${t('start.download_image')} — ${modelLabel(model)}`}
                              >
                                <DownloadIcon className="w-4 h-4" />
                                {t('start.download_image')}
                              </button>
                            </div>
                          </>
                        ) : (
                          <div className="flex-1 flex items-center justify-center p-6 min-h-[10rem]">
                            {failure && (
                              <ErrorDisplay
                                message={formatApiErrorMessage(failure.reason, t, 'generation')}
                                className="text-center"
                              />
                            )}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>

                <button type="button" onClick={handleCompareReset} className={UI_BTN_GHOST}>
                  {t('start.generate_new')}
                </button>
              </>
            )}
          </div>
        ) : (
          <div className={`${UI_CARD} animate-fade-in w-full max-w-4xl space-y-4 p-4 sm:p-6`}>
            {viralTemplateId && (
              <ViralTemplateBanner
                templateId={viralTemplateId}
                hintKey="viral.generate_for_template"
                testId="viral-template-banner-generate"
              />
            )}
            <div className="space-y-2">
              <label htmlFor="generate-prompt" className="block text-sm font-semibold theme-ink">
                {t('start.generate_prompt_label')}
              </label>
              <textarea
                id="generate-prompt"
                value={generationPrompt}
                onChange={(e) => setGenerationPrompt(e.target.value)}
                placeholder={t('start.prompt_placeholder')}
                className={`${UI_INPUT} block min-h-28 resize-y text-base sm:min-h-32`}
                disabled={busy}
                rows={4}
                data-testid="generate-prompt"
              />
            </div>
            <div className="studio-generate-actions flex flex-col items-center gap-2 sm:flex-row sm:gap-4">
              <button
                type="button"
                onClick={compareEnabled ? handleCompareGenerateClick : handleGenerateClick}
                disabled={anyRunning || !generationPrompt.trim()}
                aria-busy={busy}
                className={`${UI_BTN_PRIMARY} min-h-12 w-full sm:w-auto`}
              >
                {busy ? (
                  <>
                    <BloomFlowerLoader size={24} className="shrink-0" />{' '}
                    {compareEnabled ? t('start.compare_generating') : t('start.generating')}
                  </>
                ) : (
                  <>
                    <MagicWandIcon className="w-6 h-6" />{' '}
                    {compareEnabled
                      ? t('start.compare_generate_button')
                      : t('start.generate_button')}
                  </>
                )}
              </button>
              {compareEnabled ? (
                <p className="theme-ink-muted text-sm" role="status">
                  {zh ? '提示詞及所有參考圖將傳送至' : 'Prompt and all references go to'}{' '}
                  {settings.imageProvider} + {providerOf(effectiveCompareModel)} ·{' '}
                  {priceA !== undefined && priceB !== undefined
                    ? '≈ $' + (priceA + priceB).toFixed(4)
                    : zh
                      ? '總價未知'
                      : 'Total unknown'}
                </p>
              ) : (
                <CostEstimateBadge
                  quantity={numberOfImages}
                  imageSize="1K"
                  className="theme-ink-muted sm:text-left"
                />
              )}
            </div>
            {error && <ErrorDisplay message={error} className="w-full" />}
            {generationRun.failures.length > 0 && !compareEnabled && (
              <GenerationFailureNotice {...generationRun} onRetry={handleGenerationRetryFailed} />
            )}

            {((settings.imageProvider === 'gemini' &&
              settings.model === 'gemini-nano-banana-2.1') ||
              (compareEnabled && effectiveCompareModel === 'gemini-nano-banana-2.1')) && (
              <p className="text-sm theme-ink-muted">{t('start.generate_pro_slow_hint')}</p>
            )}

            <ApiKeyNotice inline />
            <div className="rounded-xl border theme-border">
              <button
                type="button"
                className="flex min-h-12 w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left focus:outline-none focus-visible:brand-ring sm:px-4"
                aria-expanded={settingsOpen}
                aria-controls="generate-settings"
                onClick={() => setSettingsOpen((open) => !open)}
              >
                <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5">
                  <span className="text-sm font-semibold theme-ink">
                    {t('start.generate_settings')}
                  </span>
                  <span className="text-sm theme-ink-muted">
                    {aspectRatio} · {outputSummary}
                    {referenceCount > 0 && (
                      <>
                        {' '}
                        ·{' '}
                        {t(
                          referenceCount === 1
                            ? 'start.generate_reference_one'
                            : 'start.generate_reference_many',
                          { count: referenceCount },
                        )}
                      </>
                    )}
                  </span>
                </span>
                <ChevronDownIcon
                  className={`h-4 w-4 shrink-0 theme-ink-muted ${settingsOpen ? 'rotate-180' : ''}`}
                />
              </button>
              <div id="generate-settings" hidden={!settingsOpen}>
                <div className="space-y-5 border-t theme-border p-3 sm:p-4">
                  <div className="w-full flex flex-col lg:flex-row gap-4">
                    <div className="flex-grow">
                      <span
                        id="aspect-ratio-label"
                        className="block text-left text-sm font-medium theme-ink mb-2"
                      >
                        {t('start.aspect_ratio')}
                      </span>
                      <div
                        className="flex flex-wrap gap-2"
                        role="group"
                        aria-labelledby="aspect-ratio-label"
                      >
                        {(['1:1', '16:9', '9:16', '4:3', '3:4'] as const).map((ratio) => (
                          <button
                            key={ratio}
                            type="button"
                            onClick={() => setAspectRatio(ratio)}
                            disabled={busy}
                            aria-pressed={aspectRatio === ratio}
                            className={`${OPTION_BTN} ${
                              aspectRatio === ratio
                                ? `border  ${s.btnSecondary} text-white`
                                : 'bg-gray-800 text-gray-300 border border-gray-600 hover:bg-gray-700'
                            }`}
                          >
                            {ratio}
                          </button>
                        ))}
                      </div>
                    </div>
                    {!compareEnabled && (
                      <div className="w-full lg:w-auto">
                        <span
                          id="image-count-label"
                          className="block text-left text-sm font-medium theme-ink mb-2"
                        >
                          {t('start.image_count')}
                        </span>
                        {/* A segmented control instead of a number field: the range is 1-4,
                      so there is nothing to type and no invalid state to recover from. */}
                        <div
                          className="flex flex-wrap gap-2"
                          role="group"
                          aria-labelledby="image-count-label"
                        >
                          {[1, 2, 3, 4].map((count) => (
                            <button
                              key={count}
                              type="button"
                              onClick={() => setNumberOfImages(count)}
                              disabled={busy}
                              aria-pressed={numberOfImages === count}
                              className={`${OPTION_BTN} min-w-[3rem] ${
                                numberOfImages === count
                                  ? `border  ${s.btnSecondary} text-white`
                                  : 'bg-gray-800 text-gray-300 border border-gray-600 hover:bg-gray-700'
                              }`}
                            >
                              {count}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="w-full text-left">
                    <span className={UI_LABEL_HINT}>{t('start.reference_image_label')}</span>
                    <p className="text-sm text-gray-400 mb-2">{t('start.reference_image_hint')}</p>
                    {referenceFile ? (
                      <div className="flex items-center gap-3">
                        <div className="w-16 h-16 rounded-xl overflow-hidden border border-gray-600 bg-gray-900 flex-shrink-0">
                          {referenceUrl && (
                            <img
                              src={referenceUrl}
                              alt={t('start.reference_image_label')}
                              className="w-full h-full object-cover"
                            />
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => setReferenceFile(null)}
                          disabled={anyRunning}
                          className="text-sm text-gray-400 hover:text-red-400 transition-colors disabled:opacity-50"
                        >
                          {t('start.reference_image_remove')}
                        </button>
                      </div>
                    ) : (
                      <label
                        htmlFor="generate-reference-upload"
                        className={`${UI_FILE_PICKER} focus-within:brand-ring`}
                      >
                        <input
                          id="generate-reference-upload"
                          type="file"
                          className="sr-only"
                          accept="image/*"
                          disabled={anyRunning}
                          onChange={handleReferenceFileChange}
                        />
                        <UploadIcon className="w-4 h-4" />
                        {t('start.reference_image_btn')}
                      </label>
                    )}
                  </div>

                  {(referencesLoading || materialReferences.length > 0) && (
                    <section
                      className="w-full text-left space-y-3"
                      aria-label={zh ? '已選參考素材' : 'Selected reference materials'}
                    >
                      <h2 className="text-base font-semibold theme-ink">
                        {zh ? '已選參考素材' : 'Selected reference materials'}
                      </h2>
                      {referencesLoading && (
                        <p role="status" className="text-sm theme-ink-muted">
                          {zh ? '正在載入參考素材…' : 'Loading reference materials…'}
                        </p>
                      )}
                      <ol className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {materialReferences.map(({ material }, index) => (
                          <li key={material.id} className="flex items-center gap-3 min-w-0">
                            <img
                              src={publicAssetUrl(material.image)}
                              alt={zh ? material.titleZh : material.title}
                              className="w-16 h-16 object-contain shrink-0 rounded-lg theme-raised"
                            />
                            <div className="min-w-0 flex-1 text-sm">
                              <p className="theme-ink">
                                {index + (referenceFile ? 2 : 1)} ·{' '}
                                {zh ? material.titleZh : material.title}
                              </p>
                              <p className="theme-ink-muted">{roleLabels[material.role]}</p>
                            </div>
                            <button
                              type="button"
                              className={UI_BTN_SECONDARY}
                              disabled={anyRunning}
                              onClick={() =>
                                setMaterialReferences((current) =>
                                  current.filter(
                                    (reference) => reference.material.id !== material.id,
                                  ),
                                )
                              }
                              aria-label={
                                zh ? `移除${material.titleZh}` : `Remove ${material.title}`
                              }
                            >
                              {zh ? '移除' : 'Remove'}
                            </button>
                          </li>
                        ))}
                      </ol>
                      <p className="text-sm theme-ink-muted">
                        {zh
                          ? '圖片依顯示順序送出，人物上傳圖會排在最前面。素材籃的原始選擇會保留。'
                          : 'Images are sent in the displayed order, after your uploaded reference. Your basket selections stay saved.'}
                      </p>
                    </section>
                  )}

                  {/* Opt-in and off by default: a visitor who just wants one image
                must never silently pay for two API calls. */}
                  {canCompare && (
                    <div
                      className={`w-full rounded-xl border bg-gray-900/30 p-4 text-left ${s.borderCard}`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <input
                          type="checkbox"
                          id="compare-models-toggle"
                          checked={compareEnabled}
                          onChange={(e) => {
                            setCompareModel(null);
                            setCompareEnabled(e.target.checked ? settings.effectiveModel : null);
                          }}
                          disabled={anyRunning}
                          className={`mt-1 w-4 h-4 rounded cursor-pointer bg-gray-800 border-gray-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-gray-800 disabled:cursor-not-allowed disabled:opacity-50 ${s.inputFocus}`}
                        />
                        <div className="flex-1 min-w-0">
                          <label
                            htmlFor="compare-models-toggle"
                            className="block text-sm font-bold theme-ink cursor-pointer"
                          >
                            {t('start.compare_toggle_label')}
                          </label>
                          <p className="text-sm theme-ink-muted mt-1">
                            {t('start.compare_cost_note')}
                          </p>

                          {compareEnabled && (
                            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                              <span className="text-gray-400">
                                {t('start.compare_comparing_label')}
                              </span>
                              <span className="px-3 py-1.5 rounded-lg bg-gray-800 border border-gray-600 theme-ink font-medium">
                                {modelLabel(settings.effectiveModel)}
                              </span>
                              <span className="theme-ink-muted" aria-hidden="true">
                                {t('start.compare_vs')}
                              </span>
                              <label htmlFor="compare-second-model" className="sr-only">
                                {t('start.compare_second_model_label')}
                              </label>
                              <select
                                id="compare-second-model"
                                value={effectiveCompareModel}
                                onChange={(e) => setCompareModel(e.target.value)}
                                disabled={anyRunning}
                                className={UI_INPUT}
                              >
                                {otherModels.map((m) => (
                                  <option key={m} value={m}>
                                    {modelLabel(m)}
                                  </option>
                                ))}
                              </select>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
            <details
              className={UI_CARD + ' text-left p-4 w-full theme-ink'}
              onToggle={(event) => {
                if (event.currentTarget.open) setToolsOpen(true);
              }}
            >
              <summary className="font-semibold cursor-pointer">
                {zh ? '提示詞、攝影與角色' : 'Prompt, photography & characters'}
              </summary>
              {toolsOpen && (
                <Suspense fallback={<BloomFlowerLoader />}>
                  <PromptAssistant
                    prompt={generationPrompt}
                    onApply={setGenerationPrompt}
                    reference={referenceFile}
                    disabled={anyRunning}
                  />
                  <CharacterProfiles
                    disabled={anyRunning}
                    onUse={(file, description) => {
                      setReferenceFile(file, true);
                      setGenerationPrompt((current) =>
                        [current.trim(), description].filter(Boolean).join('\n'),
                      );
                    }}
                  />
                </Suspense>
              )}
            </details>
            {characterReference && (
              <p role="status" className="theme-ink-muted text-sm">
                {zh
                  ? '角色參考已套用，可在圖片設定移除。'
                  : 'Character attached. Remove it in Image settings.'}
              </p>
            )}
            <GenerationPresets
              current={{ prompt: generationPrompt, ratio: aspectRatio, count: numberOfImages }}
              disabled={anyRunning || compareEnabled}
              apply={(preset) => {
                setGenerationPrompt(preset.prompt);
                setAspectRatio(preset.ratio);
                setNumberOfImages(preset.count);
                setError(null);
              }}
            />
            <SavedPromptsBar
              scope="generate"
              value={generationPrompt}
              onApply={setGenerationPrompt}
              disabled={busy}
              className="w-full"
            />
          </div>
        )}

        <DemoModeBanner />

        {generatedImages.length === 0 &&
          !isGenerating &&
          !(compareEnabled && (compareRun.isRunning || compareResults.length > 0)) && (
            <>
              <Suspense fallback={null}>
                <ViralTemplatesSection className="max-w-4xl" presentation="generate" />
              </Suspense>
              <ExampleShowcase feature="generate" />
            </>
          )}
      </div>
    </div>
  );
};

export default GenerateStartScreen;
