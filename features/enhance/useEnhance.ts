/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { useToolImage } from '../../hooks/useToolImage';
import { useCallback, useEffect, useState, type ChangeEvent, type DragEvent } from 'react';
import { useLanguage } from '../../contexts/LanguageContext';
import {
  removeBackground,
  upscale2x,
  type LocalEnhanceProgress,
  type LocalEnhanceTask,
} from '../../services/localEnhance';
import { useImageInput } from '../../hooks/useImageInput';
import { useGenerationTask } from '../../hooks/useGenerationTask';
import { useHistoryReplay } from '../../hooks/useHistoryReplay';
import { useStudioDraft } from '../../hooks/useStudioDraft';
import { logger } from '../../utils/logger';

export function useEnhance() {
  const { t } = useLanguage();
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [task, setTask] = useState<LocalEnhanceTask>('remove-bg');
  const { run, cancel, loading } = useGenerationTask('enhance.title');
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<LocalEnhanceProgress | null>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  useToolImage(setFile);
  useStudioDraft('enhance', { task }, file ? [file] : []);
  useHistoryReplay(({ type, sourceBlob, draftFiles, options }) => {
    if (type !== 'enhance') return;
    if (draftFiles?.[0]) setFile(draftFiles[0]);
    else if (sourceBlob) setFile(new File([sourceBlob], 'source.png', { type: sourceBlob.type }));
    if (options?.task === 'remove-bg' || options?.task === 'upscale-2x') setTask(options.task);
  });
  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const { select: applySelectedFile, validating } = useImageInput((valid) => {
    setFile(valid);
    setResult(null);
    setProgress(null);
  }, setError);

  const handleFileChange = useCallback(
    (e: ChangeEvent<HTMLInputElement>) => {
      const selected = e.target.files?.[0];
      if (selected) applySelectedFile(selected);
      e.target.value = '';
    },
    [applySelectedFile],
  );

  const handleDragOver = useCallback((e: DragEvent) => {
    e.preventDefault();
    setIsDraggingOver(true);
  }, []);

  const handleDragLeave = useCallback(() => {
    setIsDraggingOver(false);
  }, []);

  const handleDrop = useCallback(
    (e: DragEvent) => {
      e.preventDefault();
      setIsDraggingOver(false);
      const dropped = e.dataTransfer.files?.[0];
      if (dropped) applySelectedFile(dropped);
    },
    [applySelectedFile],
  );

  const handleRun = useCallback(async () => {
    if (!file) {
      setError(t('enhance.error_no_image'));
      return;
    }
    if (validating) return;
    await run(
      async (attempt) => {
        setError(null);
        setProgress({ percent: 0, statusKey: 'enhance.status_loading_model' });
        const onProgress = (p: LocalEnhanceProgress) => {
          if (attempt.isCurrent()) setProgress(p);
        };
        const dataUrl =
          task === 'remove-bg'
            ? await removeBackground(file, onProgress)
            : await upscale2x(file, onProgress);
        if (!attempt.isCurrent()) return;
        setResult(dataUrl);
        void import('../../hooks/useHistory')
          .then(({ addToHistory }) =>
            addToHistory('enhance', dataUrl, { task, provider: 'local' }, file),
          )
          .catch((e) => logger.error('History unavailable', e));
        setProgress({ percent: 100, statusKey: 'enhance.status_done' });
      },
      (err) => {
        logger.error('Enhance page failed:', err);
        setError(t('enhance.error_failed'));
        setProgress(null);
      },
    );
  }, [file, t, task, run, validating]);

  const clearResult = useCallback(() => {
    setResult(null);
    setProgress(null);
    setError(null);
  }, []);

  return {
    file,
    previewUrl,
    result,
    task,
    setTask,
    loading,
    cancel,
    validating,
    error,
    progress,
    isDraggingOver,
    handleFileChange,
    handleDragOver,
    handleDragLeave,
    handleDrop,
    handleRun,
    clearResult,
    setResult,
  };
}
