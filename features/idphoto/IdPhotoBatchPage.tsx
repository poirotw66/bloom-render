import { useStudioDraft } from '../../hooks/useStudioDraft';
import { useHistoryReplay } from '../../hooks/useHistoryReplay';
/**
 * @license
 * SPDX-License-Identifier: MIT
 *
 * Batch ID photo generation page.
 */

import { useImageBatchInput } from '../../hooks/useImageInput';
import React, { useState, useCallback, useEffect } from 'react';
import { useLanguage } from '../../contexts/LanguageContext';
import { useSettings } from '../../contexts/SettingsContext';
import { useTheme } from '../../contexts/ThemeContext';
import { useBatchProcessing } from '../../hooks/useBatchProcessing';
import { useDemoSampleFiles } from '../../hooks/useDemoSampleInput';
import { generateIdPhoto } from '../../services/geminiService';
import ApiKeyNotice from '../../components/ApiKeyNotice';
import DemoModeBanner from '../../components/DemoModeBanner';
import BatchUploadSection from '../../components/BatchUploadSection';
import BatchProgress from '../../components/BatchProgress';
import { downloadBatchWithZipFallback } from '../../utils/downloadHelpers';
import {
  UI_BTN_SECONDARY,
  UI_BTN_SUCCESS,
  UI_PAGE,
  UI_SUBTITLE,
  UI_TITLE,
  getPageSurface,
  getTitleAccent,
} from '../../utils/uiClasses';
import {
  DEFAULT_ID_TYPE,
  DEFAULT_RETOUCH_LEVEL,
  DEFAULT_OUTPUT_SPEC,
  DEFAULT_CLOTHING_OPTION,
} from '../../constants/idPhoto';
import type {
  IdPhotoType,
  RetouchLevel,
  OutputSpec,
  ClothingOption,
} from '../../constants/idPhoto';
import { dataURLtoFile } from '../../utils/fileUtils';

interface IdPhotoBatchPageProps {
  onImageSelected: (file: File) => void;
}

const IdPhotoBatchPage: React.FC<IdPhotoBatchPageProps> = ({ onImageSelected }) => {
  const { t } = useLanguage();
  const { theme } = useTheme();
  const settings = useSettings();
  const batch = useBatchProcessing<
    File,
    {
      retouchLevel: RetouchLevel;
      idType: IdPhotoType;
      outputSpec: OutputSpec;
      clothingOption: ClothingOption;
      clothingCustomText?: string;
      clothingReferenceImage?: File;
    }
  >();

  const [files, setFiles] = useState<File[]>([]);
  useStudioDraft('id-batch', {}, files, !settings.isDemoMode);
  useHistoryReplay((p) => {
    if (p.type === 'id-batch' && p.draftFiles) setFiles(p.draftFiles);
  });
  useDemoSampleFiles('idphoto', setFiles, 1);
  const [previewUrls, setPreviewUrls] = useState<string[]>([]);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [idPhotoType] = useState<IdPhotoType>(DEFAULT_ID_TYPE);
  const [idPhotoRetouchLevel] = useState<RetouchLevel>(DEFAULT_RETOUCH_LEVEL);
  const [idPhotoOutputSpec] = useState<OutputSpec>(DEFAULT_OUTPUT_SPEC);
  const [idPhotoClothingOption] = useState<ClothingOption>(DEFAULT_CLOTHING_OPTION);
  const [idPhotoClothingCustomText] = useState('');
  const [idPhotoClothingReferenceFile] = useState<File | null>(null);

  // Generate preview URLs
  useEffect(() => {
    const urls = files.map((file) => URL.createObjectURL(file));
    setPreviewUrls(urls);
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [files]);

  const [uploadError, setUploadError] = useState<string | null>(null);
  const { add, validating } = useImageBatchInput(setUploadError, settings.isDemoMode);
  const selectFiles = (files: FileList | null) =>
    add(Array.from(files ?? []).slice(0, 10), (valid) =>
      setFiles((prev) => [...prev, ...valid].slice(0, 10)),
    );
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    selectFiles(e.target.files);
    e.target.value = '';
  };

  const removeFile = useCallback((index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  }, []);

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
    selectFiles(e.dataTransfer.files);
  };

  const handleBatchGenerate = useCallback(async () => {
    if (files.length === 0) return;
    if (
      idPhotoClothingOption === 'custom' &&
      !idPhotoClothingCustomText.trim() &&
      !idPhotoClothingReferenceFile
    ) {
      return;
    }

    await batch.processBatch(files, {
      generateApi: (file, options, serviceSettings) =>
        generateIdPhoto(file, { ...options, settings: serviceSettings }),
      options: {
        retouchLevel: idPhotoRetouchLevel,
        idType: idPhotoType,
        outputSpec: idPhotoOutputSpec,
        clothingOption: idPhotoClothingOption,
        clothingCustomText:
          idPhotoClothingOption === 'custom'
            ? idPhotoClothingCustomText.trim() || undefined
            : undefined,
        clothingReferenceImage:
          idPhotoClothingOption === 'custom' && idPhotoClothingReferenceFile
            ? idPhotoClothingReferenceFile
            : undefined,
      },
      settings: settings.toServiceSettings(),
      maxConcurrent: 3,
      historyType: 'idphoto',
    });
  }, [
    files,
    idPhotoRetouchLevel,
    idPhotoType,
    idPhotoOutputSpec,
    idPhotoClothingOption,
    idPhotoClothingCustomText,
    idPhotoClothingReferenceFile,
    settings,
    batch,
  ]);

  const handleBatchDownload = useCallback(async () => {
    await downloadBatchWithZipFallback({
      sources: batch.results.map((item) => item.result),
      itemFileName: (index) => `id-photo-${index + 1}.png`,
      zipFileName: `id-photos-batch-${Date.now()}.zip`,
    });
  }, [batch.results]);

  return (
    <div className={`${UI_PAGE} ${getPageSurface(theme)}`}>
      <div className="flex flex-col items-center gap-6">
        <h1 className={UI_TITLE}>
          <span className={getTitleAccent(theme)}>{t('batch.title')}</span>
        </h1>
        <p className={UI_SUBTITLE}>{t('batch.upload_hint', { min: 1, max: 10 })}</p>

        <ApiKeyNotice />
        <DemoModeBanner />

        {batch.isProcessing ? (
          <BatchProgress
            completed={batch.progress.completed}
            total={batch.progress.total}
            current={batch.progress.current}
            results={batch.results}
            errors={batch.errors}
            onCancel={batch.cancel}
          />
        ) : batch.results.length > 0 ? (
          <div className="w-full flex flex-col gap-6">
            {batch.cancelled && (
              <p className="text-sm theme-ink-muted text-center" role="status">
                {t('batch.cancelled')}
              </p>
            )}
            <div className="flex items-center justify-center gap-4">
              <button type="button" onClick={handleBatchDownload} className={UI_BTN_SUCCESS}>
                {t('history.batch_download')} ({batch.results.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  batch.reset();
                  setFiles([]);
                }}
                className={UI_BTN_SECONDARY}
              >
                {t('start.idphoto_again')}
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
              {batch.results.map((item, idx) => (
                <div key={idx} className="flex min-w-0 flex-col gap-2">
                  <img
                    src={item.result}
                    alt={`Result ${idx + 1}`}
                    className="w-full rounded-lg border-2 border-gray-700"
                  />
                  <button
                    type="button"
                    disabled={batch.isProcessing}
                    onClick={() =>
                      onImageSelected(dataURLtoFile(item.result, `id-photo-${idx + 1}.png`))
                    }
                    className={`${UI_BTN_SECONDARY} w-full min-h-11`}
                  >
                    <span className="text-white font-bold">{t('history.edit')}</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <>
            {batch.cancelled && (
              <p className="text-sm theme-ink-muted text-center" role="status">
                {t('batch.cancelled')}
              </p>
            )}
            {/* Form options - reuse from IdPhotoForm */}
            <BatchUploadSection
              files={files}
              previewUrls={previewUrls}
              error={uploadError}
              loading={batch.isProcessing || validating}
              isDraggingOver={isDraggingOver}
              onFileChange={handleFileChange}
              onGenerate={handleBatchGenerate}
              onRemoveFile={removeFile}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              maxFiles={10}
              minFiles={1}
              icon="id"
            />
          </>
        )}
      </div>
    </div>
  );
};

export default IdPhotoBatchPage;
