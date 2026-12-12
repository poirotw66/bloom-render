/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import React from 'react';
import { useNavigate } from 'react-router-dom';
import { dataURLtoFile } from '../../utils/fileUtils';
import { ROUTES } from '../../constants/routes';
import { useLanguage } from '../../contexts/LanguageContext';
import { useTheme } from '../../contexts/ThemeContext';
import ApiKeyNotice from '../../components/ApiKeyNotice';
import DemoModeBanner from '../../components/DemoModeBanner';
import ExampleShowcase from '../../components/ExampleShowcase';
import ProgressIndicator from '../../components/ProgressIndicator';
import { useIdPhoto } from './useIdPhoto';
import IdPhotoForm from './IdPhotoForm';
import IdPhotoUploadSection from './IdPhotoUploadSection';
import IdPhotoResult from './IdPhotoResult';
import QuantitySelector from '../../components/QuantitySelector';
import GenerationFailureNotice from '../../components/GenerationFailureNotice';
import {
  UI_BTN_GHOST,
  UI_BTN_SECONDARY,
  UI_BTN_SUCCESS,
  UI_PAGE,
  UI_SUBTITLE,
  UI_TITLE,
  getPageSurface,
  getTitleAccent,
} from '../../utils/uiClasses';

interface IdPhotoPageProps {
  onImageSelected: (file: File) => void;
}

const IdPhotoPage: React.FC<IdPhotoPageProps> = ({ onImageSelected }) => {
  const { t } = useLanguage();
  const { theme } = useTheme();
  const navigate = useNavigate();
  const id = useIdPhoto();

  /** Nothing generated yet: the form is showing, so there is room for examples. */
  const isEmptyState =
    !id.idPhotoResult &&
    (!id.idPhotoResults || id.idPhotoResults.length === 0) &&
    !id.idPhotoLoading;

  const handleEditInEditor = (result: string, index?: number) => {
    if (!result) return;
    const filename = index !== undefined ? `id-photo-${index + 1}.png` : 'id-photo-export.png';
    onImageSelected(dataURLtoFile(result, filename));
  };

  return (
    <div className={`${UI_PAGE} ${getPageSurface(theme)}`}>
      <div className="flex flex-col items-center gap-6 animate-fade-in">
        <h1 className={UI_TITLE}>
          <span className={getTitleAccent(theme)}>{t('idphoto.title')}</span>
        </h1>
        <p className={UI_SUBTITLE}>{t('idphoto.subtitle')}</p>

        <ApiKeyNotice />
        <DemoModeBanner />

        {isEmptyState && (
          <div className="w-full flex justify-center">
            <button
              type="button"
              onClick={() => navigate(ROUTES.ID_PHOTO_BATCH)}
              className={UI_BTN_GHOST}
            >
              {t('batch.title')}
            </button>
          </div>
        )}

        {id.idPhotoResults && id.idPhotoResults.length > 0 ? (
          <div className="w-full flex flex-col gap-6">
            <GenerationFailureNotice
              failures={id.failures}
              requestedCount={id.requestedCount}
              succeededCount={id.succeededCount}
              isRetrying={id.isRetrying}
              onRetry={id.handleRetryFailed}
              context="idphoto"
            />
            <div className="flex items-center justify-center gap-4">
              <button
                type="button"
                onClick={id.handleIdPhotoBatchDownload}
                className={UI_BTN_SUCCESS}
              >
                {t('history.batch_download')} ({id.idPhotoResults.length})
              </button>
              <button type="button" onClick={id.clearIdPhotoResult} className={UI_BTN_SECONDARY}>
                {t('start.idphoto_again')}
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 gap-6 w-full">
              {id.idPhotoResults.map((result, idx) => (
                <IdPhotoResult
                  key={idx}
                  idPhotoResult={result}
                  originalUrl={id.idPhotoPreviewUrl}
                  idPhotoType={id.idPhotoType}
                  idPhotoRetouchLevel={id.idPhotoRetouchLevel}
                  idPhotoOutputSpec={id.idPhotoOutputSpec}
                  idPhotoSizeId={id.idPhotoSizeId}
                  idPhotoClothingOption={id.idPhotoClothingOption}
                  onAgain={id.clearIdPhotoResult}
                  hideAgain
                  onEditInEditor={() => handleEditInEditor(result, idx)}
                  onDownloadPrintSheetJpg={id.handleDownloadPrintSheetJpg}
                  onDownloadPrintSheetPdf={id.handleDownloadPrintSheetPdf}
                />
              ))}
            </div>
          </div>
        ) : id.idPhotoResult ? (
          <IdPhotoResult
            idPhotoResult={id.idPhotoResult}
            originalUrl={id.idPhotoPreviewUrl}
            idPhotoType={id.idPhotoType}
            idPhotoRetouchLevel={id.idPhotoRetouchLevel}
            idPhotoOutputSpec={id.idPhotoOutputSpec}
            idPhotoSizeId={id.idPhotoSizeId}
            idPhotoClothingOption={id.idPhotoClothingOption}
            onAgain={id.clearIdPhotoResult}
            onEditInEditor={() => handleEditInEditor(id.idPhotoResult!)}
            onDownloadPrintSheetJpg={id.handleDownloadPrintSheetJpg}
            onDownloadPrintSheetPdf={id.handleDownloadPrintSheetPdf}
          />
        ) : id.idPhotoLoading ? (
          <ProgressIndicator
            progress={id.progress}
            statusMessages={['start.idphoto_generating']}
            onCancel={id.cancelGeneration}
          />
        ) : (
          <>
            <IdPhotoUploadSection
              idPhotoPreviewUrl={id.idPhotoPreviewUrl}
              idPhotoError={id.idPhotoError}
              idPhotoLoading={id.idPhotoLoading || id.validating}
              isDraggingOver={id.isDraggingOver}
              onFileChange={id.handleIdPhotoFileChange}
              onGenerate={id.handleIdPhotoGenerate}
              onDragOver={id.handleDragOver}
              onDragLeave={id.handleDragLeave}
              onDrop={id.handleDrop}
              quantity={id.quantity}
            >
              <div className="tool-photo-settings">
                <h2 className="tool-photo-section-title">{t('settings.title')}</h2>
                <IdPhotoForm
                  idPhotoType={id.idPhotoType}
                  setIdPhotoType={id.setIdPhotoType}
                  idPhotoRetouchLevel={id.idPhotoRetouchLevel}
                  setIdPhotoRetouchLevel={id.setIdPhotoRetouchLevel}
                  idPhotoOutputSpec={id.idPhotoOutputSpec}
                  setIdPhotoOutputSpec={id.setIdPhotoOutputSpec}
                  idPhotoSizeId={id.idPhotoSizeId}
                  setIdPhotoSizeId={id.setIdPhotoSizeId}
                  idPhotoClothingOption={id.idPhotoClothingOption}
                  setIdPhotoClothingOption={id.setIdPhotoClothingOption}
                  idPhotoClothingCustomText={id.idPhotoClothingCustomText}
                  setIdPhotoClothingCustomText={id.setIdPhotoClothingCustomText}
                  idPhotoClothingReferenceFile={id.idPhotoClothingReferenceFile}
                  setIdPhotoClothingReferenceFile={id.setIdPhotoClothingReferenceFile}
                  idPhotoClothingReferenceUrl={id.idPhotoClothingReferenceUrl}
                  disabled={id.idPhotoLoading}
                />
                <div className="w-full max-w-md mx-auto">
                  <QuantitySelector
                    quantity={id.quantity}
                    onChange={id.setQuantity}
                    disabled={id.idPhotoLoading}
                  />
                </div>
              </div>
            </IdPhotoUploadSection>
          </>
        )}

        {isEmptyState && <ExampleShowcase feature="idphoto" />}
      </div>
    </div>
  );
};

export default IdPhotoPage;
