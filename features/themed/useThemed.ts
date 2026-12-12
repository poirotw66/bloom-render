import { useStudioDraft } from '../../hooks/useStudioDraft';
/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { useTaskActivity } from '../../hooks/useTaskActivity';
import { useImageInput } from '../../hooks/useImageInput';
import { useState, useCallback, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { generateThemedPhoto } from '../../services/geminiService';
import { useSettings } from '../../contexts/SettingsContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { formatApiErrorMessage } from '../../services/gemini/shared';
import { logger } from '../../utils/logger';
import { buildHistoryOptions } from '../../utils/historyOptions';
import { useHistory } from '../../hooks/useHistory';
import { useDemoSampleInput } from '../../hooks/useDemoSampleInput';
import { fileFromSourceUrl, useHistoryReplay } from '../../hooks/useHistoryReplay';
import { downloadBatchWithZipFallback } from '../../utils/downloadHelpers';
import {
  allFailedError,
  isAbortError,
  startRandomProgressTicker,
} from '../../utils/generationHelpers';
import { useGenerationFailures } from '../../hooks/useGenerationFailures';
import { useGenerationAttempt } from '../../hooks/useGenerationAttempt';
import { DEFAULT_THEMED_TYPE } from '../../constants/themed';
import type { ThemedType } from '../../types';

export function useThemed() {
  const { t } = useLanguage();
  const settings = useSettings();
  const [searchParams] = useSearchParams();
  const { addToHistory } = useHistory({ writeOnly: true });
  const run = useGenerationFailures();
  const attempts = useGenerationAttempt();
  const cancelRun = run.cancel;

  const [themedFile, setThemedFile] = useState<File | null>(null);
  const [themedResult, setThemedResult] = useState<string | null>(null);
  const [themedResults, setThemedResults] = useState<string[]>([]);
  const [themedLoading, setThemedLoading] = useState(false);
  const [themedError, setThemedError] = useState<string | null>(null);
  const [themedPreviewUrl, setThemedPreviewUrl] = useState<string | null>(null);
  const [themeType, setThemeType] = useState<ThemedType>(DEFAULT_THEMED_TYPE);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [progress, setProgress] = useState<number>(0);
  const [quantity, setQuantity] = useState<number>(1);
  const [outputSize, setOutputSize] = useState<'1K' | '2K' | '4K'>('1K');
  const [aspectRatio, setAspectRatio] = useState<'1:1' | '16:9' | '9:16'>('16:9');

  const cancelGeneration = useCallback(() => {
    attempts.cancel();
    cancelRun();
    setThemedLoading(false);
    setProgress(0);
  }, [attempts, cancelRun]);

  useDemoSampleInput('themed', setThemedFile);

  useEffect(() => {
    const typeParam = searchParams.get('type');
    if (typeParam) {
      setThemeType(typeParam as ThemedType);
    }
  }, [searchParams]);

  useStudioDraft(
    'themed',
    { themeType, outputSize, aspectRatio, quantity },
    themedFile ? [themedFile] : [],
    !settings.isDemoMode,
  );
  useHistoryReplay((payload) => {
    if (payload.type !== 'themed') return;
    const opts = payload.options ?? {};
    if (typeof opts.themeType === 'string') setThemeType(opts.themeType as ThemedType);
    if (opts.outputSize === '1K' || opts.outputSize === '2K' || opts.outputSize === '4K') {
      setOutputSize(opts.outputSize);
    }
    if (opts.aspectRatio === '1:1' || opts.aspectRatio === '16:9' || opts.aspectRatio === '9:16') {
      setAspectRatio(opts.aspectRatio);
    }
    if (payload.draftFiles && typeof opts.quantity === 'number') setQuantity(opts.quantity);
    if (payload.draftFiles?.length) setThemedFile(payload.draftFiles[0]);
    else if (payload.sourceUrl) {
      void fileFromSourceUrl(payload.sourceUrl, 'themed-source.png').then(setThemedFile);
    }
  });

  useEffect(() => {
    if (themedFile) {
      const u = URL.createObjectURL(themedFile);
      setThemedPreviewUrl(u);
      return () => URL.revokeObjectURL(u);
    } else {
      setThemedPreviewUrl(null);
    }
  }, [themedFile]);

  const { select, validating } = useImageInput((file) => {
    setThemedFile(file);
    setThemedResult(null);
    setThemedResults([]);
  }, setThemedError);
  const handleThemedFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    void select(e.target.files?.[0]);
    e.target.value = '';
  };

  const generateOne = useCallback(
    (file: File, variationIndex: number, signal: AbortSignal) =>
      generateThemedPhoto(file, {
        themeType,
        settings: settings.toServiceSettings(signal),
        variationIndex,
        outputSize,
        aspectRatio,
      })
        .then(async (url) => {
          if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
          await addToHistory(
            'themed',
            url,
            buildHistoryOptions('themed', settings, {
              themeType,
              outputSize,
              aspectRatio,
              variationIndex,
            }),
            file,
          );
          return url;
        })
        .catch((err) => {
          if (!isAbortError(err))
            logger.error(`Themed generation error for item ${variationIndex + 1}:`, err);
          throw err;
        }),
    [themeType, settings, outputSize, aspectRatio, addToHistory],
  );

  const handleThemedGenerate = useCallback(async () => {
    if (!themedFile) {
      setThemedError(t('themed.error_no_image'));
      return;
    }
    const attempt = attempts.begin();
    if (!attempt.isCurrent()) return;
    setThemedError(null);
    setThemedLoading(true);
    setProgress(0);
    setThemedResult(null);
    setThemedResults([]);
    run.reset();

    const stopProgress = startRandomProgressTicker((value) => {
      if (attempt.isCurrent()) setProgress(value);
    });
    attempt.onCleanup(stopProgress);

    try {
      const { results, failures, cancelled } = await run.runBatch(quantity, (index, signal) =>
        generateOne(themedFile, index, signal),
      );

      // The user asked to stop: fall back to the form, no error, no partial notice.
      if (cancelled || !attempt.isCurrent()) return;

      setProgress(100);

      if (results.length === 0) {
        throw allFailedError(failures);
      }

      // Always use the list form when some slots failed, so the partial-result
      // notice and its retry button have somewhere to live.
      if (results.length === 1 && quantity === 1) {
        setThemedResult(results[0]);
      } else {
        setThemedResults(results);
      }
    } catch (err) {
      if (!attempt.isCurrent()) return;
      setThemedError(formatApiErrorMessage(err, t, 'themed'));
      logger.error('Themed generation error:', err);
    } finally {
      if (attempt.isCurrent()) {
        setThemedLoading(false);
        setProgress(0);
      }
      attempts.finish(attempt);
    }
  }, [attempts, themedFile, t, quantity, run, generateOne]);

  const handleRetryFailed = useCallback(async () => {
    if (!themedFile) return;

    const attempt = attempts.begin();
    if (!attempt.isCurrent()) return;
    try {
      const { results: recovered, cancelled } = await run.retryFailed((index, signal) =>
        generateOne(themedFile, index, signal),
      );
      if (cancelled || !attempt.isCurrent() || recovered.length === 0) return;

      setThemedResults((prev) => [...prev, ...recovered]);
      setThemedResult(null);
    } catch (err) {
      if (!attempt.isCurrent()) return;
      setThemedError(formatApiErrorMessage(err, t, 'themed'));
      logger.error('Themed retry error:', err);
    } finally {
      attempts.finish(attempt);
    }
  }, [attempts, themedFile, run, generateOne, t]);

  const handleThemedDownload = useCallback(() => {
    if (!themedResult) return;
    const a = document.createElement('a');
    a.href = themedResult;
    a.download = `themed-${Date.now()}.png`;
    a.click();
  }, [themedResult]);

  const clearThemedResult = useCallback(() => {
    cancelGeneration();
    setThemedResult(null);
    setThemedResults([]);
    run.reset();
  }, [run, cancelGeneration]);

  const handleThemedBatchDownload = useCallback(async () => {
    if (themedResults.length === 0) return;

    await downloadBatchWithZipFallback({
      sources: themedResults,
      itemFileName: (index) => `themed-${index + 1}.png`,
      zipFileName: `themed-${Date.now()}.zip`,
    });
  }, [themedResults]);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingOver(true);
  }, []);

  const handleDragLeave = useCallback(() => {
    setIsDraggingOver(false);
  }, []);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingOver(false);
    void select(e.dataTransfer.files?.[0]);
  };

  useTaskActivity('history.type.themed', run, cancelGeneration, handleRetryFailed);

  return {
    validating,
    themedFile,
    themedResult,
    themedResults,
    themedLoading,
    themedError,
    themedPreviewUrl,
    themeType,
    setThemeType,
    progress,
    quantity,
    setQuantity,
    outputSize,
    setOutputSize,
    aspectRatio,
    setAspectRatio,
    handleThemedFileChange,
    handleThemedGenerate,
    handleThemedDownload,
    handleThemedBatchDownload,
    clearThemedResult,
    failures: run.failures,
    requestedCount: run.requestedCount,
    succeededCount: run.succeededCount,
    isRetrying: run.isRetrying,
    isRunning: run.isRunning,
    cancelGeneration,
    handleRetryFailed,
    isDraggingOver,
    handleDragOver,
    handleDragLeave,
    handleDrop,
  };
}
