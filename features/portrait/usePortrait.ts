import { useStudioDraft } from '../../hooks/useStudioDraft';
/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { useTaskActivity } from '../../hooks/useTaskActivity';
import { useImageInput } from '../../hooks/useImageInput';
import React, { useState, useCallback, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { generateProfessionalPortrait } from '../../services/geminiService';
import { useSettings } from '../../contexts/SettingsContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { formatApiErrorMessage, supportsMultiResolution } from '../../services/gemini/shared';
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
import { DEFAULT_PORTRAIT_TYPE, DEFAULT_PORTRAIT_SPEC } from '../../constants/portrait';
import type { PortraitType, OutputSpec } from '../../types';

export function usePortrait() {
  const { t } = useLanguage();
  const settings = useSettings();
  const [searchParams] = useSearchParams();
  const { addToHistory } = useHistory({ writeOnly: true });
  const run = useGenerationFailures();
  const attempts = useGenerationAttempt();
  const cancelRun = run.cancel;

  const [portraitFile, setPortraitFile] = useState<File | null>(null);
  const [portraitResult, setPortraitResult] = useState<string | null>(null);
  const [portraitResults, setPortraitResults] = useState<string[]>([]);
  const [portraitLoading, setPortraitLoading] = useState(false);
  const [portraitError, setPortraitError] = useState<string | null>(null);
  const [portraitPreviewUrl, setPortraitPreviewUrl] = useState<string | null>(null);
  const [portraitType, setPortraitType] = useState<PortraitType>(DEFAULT_PORTRAIT_TYPE);
  const [portraitOutputSpec, setPortraitOutputSpec] = useState<OutputSpec>(DEFAULT_PORTRAIT_SPEC);
  const [imageSize, setImageSize] = useState<'1K' | '2K' | '4K'>('1K');
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [progress, setProgress] = useState<number>(0);
  const [quantity, setQuantity] = useState<number>(1);

  const cancelGeneration = useCallback(() => {
    attempts.cancel();
    cancelRun();
    setPortraitLoading(false);
    setProgress(0);
  }, [attempts, cancelRun]);

  useDemoSampleInput('portrait', setPortraitFile);

  useEffect(() => {
    if (!supportsMultiResolution(settings.effectiveModel) && imageSize !== '1K') {
      setImageSize('1K');
    }
  }, [settings.effectiveModel, imageSize]);

  useEffect(() => {
    const typeParam = searchParams.get('type');
    if (typeParam) {
      setPortraitType(typeParam as PortraitType);
    }
    const specParam = searchParams.get('spec');
    if (specParam && ['half_body', 'full_body'].includes(specParam)) {
      setPortraitOutputSpec(specParam as OutputSpec);
    }
  }, [searchParams]);

  useStudioDraft(
    'portrait',
    { portraitType, outputSpec: portraitOutputSpec, imageSize, quantity },
    portraitFile ? [portraitFile] : [],
    !settings.isDemoMode,
  );
  useHistoryReplay((payload) => {
    if (payload.type !== 'portrait') return;
    const opts = payload.options ?? {};
    if (typeof opts.portraitType === 'string') setPortraitType(opts.portraitType as PortraitType);
    if (typeof opts.outputSpec === 'string') setPortraitOutputSpec(opts.outputSpec as OutputSpec);
    if (opts.imageSize === '1K' || opts.imageSize === '2K' || opts.imageSize === '4K') {
      setImageSize(opts.imageSize);
    }
    if (payload.draftFiles && typeof opts.quantity === 'number') setQuantity(opts.quantity);
    if (payload.draftFiles?.length) setPortraitFile(payload.draftFiles[0]);
    else if (payload.sourceUrl) {
      void fileFromSourceUrl(payload.sourceUrl, 'portrait-source.png').then(setPortraitFile);
    }
  });

  useEffect(() => {
    if (portraitFile) {
      const u = URL.createObjectURL(portraitFile);
      setPortraitPreviewUrl(u);
      return () => URL.revokeObjectURL(u);
    } else {
      setPortraitPreviewUrl(null);
    }
  }, [portraitFile]);

  const { select, validating } = useImageInput((file) => {
    setPortraitFile(file);
    setPortraitResult(null);
    setPortraitResults([]);
  }, setPortraitError);
  const handlePortraitFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    void select(e.target.files?.[0]);
    e.target.value = '';
  };

  const generateOne = useCallback(
    (file: File, variationIndex: number, signal: AbortSignal) =>
      generateProfessionalPortrait(file, {
        portraitType,
        outputSpec: portraitOutputSpec,
        imageSize,
        settings: settings.toServiceSettings(signal),
        variationIndex,
      })
        .then(async (url) => {
          if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
          await addToHistory(
            'portrait',
            url,
            buildHistoryOptions('portrait', settings, {
              portraitType,
              outputSpec: portraitOutputSpec,
              imageSize,
              variationIndex,
            }),
            file,
          );
          return url;
        })
        .catch((err) => {
          if (!isAbortError(err))
            logger.error(`Portrait generation error for item ${variationIndex + 1}:`, err);
          throw err;
        }),
    [portraitType, portraitOutputSpec, imageSize, settings, addToHistory],
  );

  const handlePortraitGenerate = useCallback(async () => {
    if (!portraitFile) {
      setPortraitError(t('portrait.error_no_image'));
      return;
    }
    const attempt = attempts.begin();
    if (!attempt.isCurrent()) return;
    setPortraitError(null);
    setPortraitLoading(true);
    setProgress(0);
    setPortraitResult(null);
    setPortraitResults([]);
    run.reset();

    const stopProgress = startRandomProgressTicker((value) => {
      if (attempt.isCurrent()) setProgress(value);
    });
    attempt.onCleanup(stopProgress);

    try {
      const { results, failures, cancelled } = await run.runBatch(quantity, (index, signal) =>
        generateOne(portraitFile, index, signal),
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
        setPortraitResult(results[0]);
      } else {
        setPortraitResults(results);
      }
    } catch (err) {
      if (!attempt.isCurrent()) return;
      setPortraitError(formatApiErrorMessage(err, t, 'portrait'));
      logger.error('Portrait generation error:', err);
    } finally {
      if (attempt.isCurrent()) {
        setPortraitLoading(false);
        setProgress(0);
      }
      attempts.finish(attempt);
    }
  }, [attempts, portraitFile, t, quantity, run, generateOne]);

  const handleRetryFailed = useCallback(async () => {
    if (!portraitFile) return;

    const attempt = attempts.begin();
    if (!attempt.isCurrent()) return;
    try {
      const { results: recovered, cancelled } = await run.retryFailed((index, signal) =>
        generateOne(portraitFile, index, signal),
      );
      if (cancelled || !attempt.isCurrent() || recovered.length === 0) return;

      setPortraitResults((prev) => [...prev, ...recovered]);
      setPortraitResult(null);
    } catch (err) {
      if (!attempt.isCurrent()) return;
      setPortraitError(formatApiErrorMessage(err, t, 'portrait'));
      logger.error('Portrait retry error:', err);
    } finally {
      attempts.finish(attempt);
    }
  }, [attempts, portraitFile, run, generateOne, t]);

  const handlePortraitDownload = useCallback(() => {
    if (!portraitResult) return;
    const a = document.createElement('a');
    a.href = portraitResult;
    a.download = `portrait-${Date.now()}.png`;
    a.click();
  }, [portraitResult]);

  const clearPortraitResult = useCallback(() => {
    cancelGeneration();
    setPortraitResult(null);
    setPortraitResults([]);
    run.reset();
  }, [run, cancelGeneration]);

  const handlePortraitBatchDownload = useCallback(async () => {
    if (portraitResults.length === 0) return;

    await downloadBatchWithZipFallback({
      sources: portraitResults,
      itemFileName: (index) => `portrait-${index + 1}.png`,
      zipFileName: `portraits-${Date.now()}.zip`,
    });
  }, [portraitResults]);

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

  useTaskActivity('history.type.portrait', run, cancelGeneration, handleRetryFailed);

  return {
    validating,
    portraitFile,
    portraitResult,
    portraitResults,
    portraitLoading,
    portraitError,
    portraitPreviewUrl,
    portraitType,
    setPortraitType,
    portraitOutputSpec,
    setPortraitOutputSpec,
    imageSize,
    setImageSize,
    progress,
    quantity,
    setQuantity,
    handlePortraitFileChange,
    handlePortraitGenerate,
    handlePortraitDownload,
    handlePortraitBatchDownload,
    clearPortraitResult,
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
