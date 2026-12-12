import { useStudioDraft } from '../../hooks/useStudioDraft';
/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { useToolImage } from '../../hooks/useToolImage';
import { useCallback, useEffect, useState } from 'react';
import { generateRestoredPhoto } from '../../services/geminiService';
import { useSettings } from '../../contexts/SettingsContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { formatApiErrorMessage } from '../../services/gemini/shared';
import { upscale2x } from '../../services/localEnhance';
import { logger } from '../../utils/logger';
import { buildHistoryOptions } from '../../utils/historyOptions';
import { useHistory } from '../../hooks/useHistory';
import { useDemoSampleInput } from '../../hooks/useDemoSampleInput';
import { fileFromSourceUrl, useHistoryReplay } from '../../hooks/useHistoryReplay';
import { useGenerationTask } from '../../hooks/useGenerationTask';
import { useImageInput } from '../../hooks/useImageInput';
import { startRandomProgressTicker } from '../../utils/generationHelpers';
import { buildRemixUrl } from '../../utils/remixLink';

export function useRestore() {
  const { t } = useLanguage();
  const settings = useSettings();
  const { addToHistory } = useHistory({ writeOnly: true });

  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const { loading, run, cancel } = useGenerationTask('restore.title');
  const [upscaled, setUpscaled] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [colorize, setColorize] = useState(true);
  const [upscaleAfter, setUpscaleAfter] = useState(false);
  const [upscaling, setUpscaling] = useState(false);

  useToolImage(setFile);
  useDemoSampleInput('restore', setFile);

  useStudioDraft('restore', { colorize, upscaleAfter }, file ? [file] : [], !settings.isDemoMode);
  useHistoryReplay((payload) => {
    if (payload.type !== 'restore') return;
    const opts = payload.options ?? {};
    if (typeof opts.colorize === 'boolean') setColorize(opts.colorize);
    if (typeof opts.upscaleAfter === 'boolean') setUpscaleAfter(opts.upscaleAfter);
    if (payload.draftFiles?.length) setFile(payload.draftFiles[0]);
    else if (payload.sourceUrl) {
      void fileFromSourceUrl(payload.sourceUrl, 'restore-source.png').then(setFile);
    }
  });

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return;
    }
    const u = URL.createObjectURL(file);
    setPreviewUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);

  const { select, validating } = useImageInput((valid) => {
    setFile(valid);
    setResult(null);
  }, setError);
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    void select(e.target.files?.[0]);
    e.target.value = '';
  };

  const clearResult = useCallback(() => {
    setResult(null);
    setError(null);
    setProgress(0);
  }, []);

  const remixUrl = buildRemixUrl({
    v: 1,
    f: 'restore',
    p: colorize ? 'colorize' : 'restore-only',
  });

  const handleGenerate = async (retryUpscale = false) => {
    if (validating) return;
    if (!file || (retryUpscale && !result)) {
      setError(t('restore.error_no_photo'));
      return;
    }
    await run(
      async (attempt) => {
        setError(null);
        attempt.onCleanup(() => {
          if (attempt.signal.aborted) {
            setUpscaling(false);
            if (retryUpscale) setError(t('restore.upscale_failed'));
          }
        });
        setUpscaled(false);
        setProgress(5);
        const stop = startRandomProgressTicker(setProgress, {
          maxBeforeDone: 75,
          randomStepMax: 5,
        });
        attempt.onCleanup(stop);
        let url =
          retryUpscale && result
            ? result
            : await generateRestoredPhoto(file, {
                colorize,
                settings: settings.toServiceSettings(attempt.signal),
              });
        if (!attempt.isCurrent()) return;
        stop();
        let completed = false;
        if (upscaleAfter) {
          setUpscaling(true);
          setProgress(82);
          try {
            url = await upscale2x(url, (p) => {
              if (attempt.isCurrent())
                setProgress(82 + Math.round((Math.min(100, Math.max(0, p.percent)) / 100) * 15));
            });
            completed = true;
          } catch (error) {
            if (!attempt.isCurrent()) return;
            logger.error('Restore upscale failed:', error);
            setError(t('restore.upscale_failed'));
          } finally {
            if (attempt.isCurrent()) setUpscaling(false);
          }
        }
        if (!attempt.isCurrent()) return;
        if (!retryUpscale || completed) {
          await addToHistory(
            'restore',
            url,
            buildHistoryOptions('restore', settings, {
              colorize,
              upscaleAfter: completed,
              upscaleRequested: upscaleAfter,
            }),
            file,
          );
        }
        if (!attempt.isCurrent()) return;
        setUpscaled(completed);
        setResult(url);
        setProgress(100);
        if (retryUpscale && !completed) return false;
      },
      (err) => setError(formatApiErrorMessage(err, t)),
    );
  };

  return {
    file,
    setFile,
    select,
    validating,
    upscaled,
    cancel,
    previewUrl,
    result,
    loading,
    upscaling,
    error,
    progress,
    isDraggingOver,
    setIsDraggingOver,
    colorize,
    setColorize,
    upscaleAfter,
    setUpscaleAfter,
    handleFileChange,
    handleGenerate,
    clearResult,
    remixUrl,
  };
}
