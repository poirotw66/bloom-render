import React from 'react';
import { useTheme } from '../contexts/ThemeContext';
import { useLanguage } from '../contexts/LanguageContext';
import { themeStyles } from './startScreenStyles';
import { DownloadIcon, EditIcon } from './icons';
import { UI_BTN_PRIMARY, UI_BTN_SECONDARY, UI_BTN_GHOST, UI_BTN_SUCCESS } from '../utils/uiClasses';
import { downloadBatchWithZipFallback } from '../utils/downloadHelpers';
import { dataURLtoFile } from '../utils/fileUtils';
import type { GenerationRunState } from '../hooks/useGenerationFailures';
import GenerationFailureNotice from './GenerationFailureNotice';
import ContinueWithImage from './ContinueWithImage';
import ResultActions from './ResultActions';
import ResultImage from './ResultImage';

export default function GenerationResults({
  generatedImages,
  referenceUrl,
  generationRun,
  handleGenerationRetryFailed,
  handleGenerationReset,
  onImageSelected,
}: {
  generatedImages: string[];
  referenceUrl: string | null;
  generationRun: GenerationRunState;
  handleGenerationRetryFailed: () => void;
  handleGenerationReset: () => void;
  onImageSelected: (file: File) => void;
}) {
  const { t } = useLanguage();
  const { theme } = useTheme();
  const s = themeStyles[theme];
  const handleSelectGenerated = (url: string, index: number) => {
    const newFile = dataURLtoFile(url, `generated-${index + 1}.png`);
    onImageSelected(newFile);
  };

  const handleDownloadOne = (dataUrl: string, index: number) => {
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `generated-${index + 1}.png`;
    link.click();
  };

  const handleDownloadAllZip = async () => {
    await downloadBatchWithZipFallback({
      sources: generatedImages,
      itemFileName: (i) => `generated-${i + 1}.png`,
      zipFileName: `generated-images-${Date.now()}.zip`,
    });
  };

  return (
    <div
      className={`flex flex-col items-center gap-6 w-full max-w-4xl animate-fade-in bg-gray-800/40 p-6 rounded-2xl border ${s.borderCard}`}
    >
      <h3 className="text-xl font-bold text-white">{t('start.select_image')}</h3>
      <GenerationFailureNotice
        failures={generationRun.failures}
        requestedCount={generationRun.requestedCount}
        succeededCount={generationRun.succeededCount}
        isRetrying={generationRun.isRetrying}
        onRetry={handleGenerationRetryFailed}
        context="generation"
      />
      <div className="flex flex-wrap items-center justify-center gap-3 w-full">
        {generatedImages.length > 1 && (
          <button type="button" onClick={handleDownloadAllZip} className={UI_BTN_SUCCESS}>
            <DownloadIcon className="w-5 h-5" />
            {t('start.download_all_zip')}
          </button>
        )}
        <button
          type="button"
          onClick={handleGenerationReset}
          disabled={generationRun.isRunning}
          className={UI_BTN_GHOST}
        >
          {t('start.generate_new')}
        </button>
      </div>
      <div
        className={`grid gap-4 w-full ${generatedImages.length >= 2 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}
      >
        {generatedImages.map((url, idx) => (
          <article
            key={idx}
            className={`group rounded-xl overflow-hidden border transition-colors duration-200 bg-gray-900 ${
              theme === 'newyear'
                ? 'border-red-900/40 hover:border-red-400'
                : theme === 'bloom'
                  ? 'brand-border-soft hover:brand-border-soft'
                  : 'border-slate-700 hover:border-blue-400'
            }`}
          >
            <div className="aspect-square flex items-center justify-center bg-gray-950 p-3">
              <ResultImage
                resultUrl={url}
                originalUrl={referenceUrl}
                alt={`${t('start.select_image')} ${idx + 1}`}
                imageClassName="max-w-full max-h-full w-auto h-auto object-contain"
              />
            </div>
            <div className="p-3 flex flex-col gap-3">
              <span className="text-sm font-medium text-gray-300">
                {t('start.select_image')} {idx + 1}
              </span>
              <ResultActions
                result={url}
                originalUrl={referenceUrl}
                fileBaseName={`generated-${idx + 1}`}
              />
              <ContinueWithImage image={url} />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleSelectGenerated(url, idx)}
                  disabled={generationRun.isRunning}
                  className={UI_BTN_PRIMARY}
                  aria-label={`${t('start.edit_this')} ${idx + 1}`}
                >
                  <EditIcon className="w-4 h-4" />
                  {t('start.edit_this')}
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadOne(url, idx)}
                  className={UI_BTN_SECONDARY}
                  aria-label={t('start.download_image')}
                >
                  <DownloadIcon className="w-4 h-4" />
                  {t('start.download_image')}
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
