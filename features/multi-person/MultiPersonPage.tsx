import { ErrorBoundary } from '../../components/ErrorBoundary';
import { posePreview, stylePreview, styleGalleryPreview } from '../../constants/twoPersonPreviews';
/**
 * @license
 * SPDX-License-Identifier: MIT
 *
 * Multi-person viral synthesis UI (2–4 uploads + multi-person templates).
 */

import { useImageBatchInput } from '../../hooks/useImageInput';
import React, { useRef, useState, lazy, Suspense } from 'react';
import { Link } from 'react-router-dom';
import ApiKeyNotice from '../../components/ApiKeyNotice';
import CostEstimateBadge from '../../components/CostEstimateBadge';
import DemoModeBanner from '../../components/DemoModeBanner';

import { ROUTES } from '../../constants/routes';
import { useLanguage } from '../../contexts/LanguageContext';
import { useSettings } from '../../contexts/SettingsContext';
import { useTheme } from '../../contexts/ThemeContext';
import { publicAssetUrl } from '../../utils/publicAsset';
import {
  UI_BTN_PRIMARY,
  UI_BTN_SECONDARY,
  UI_CHIP_ACTIVE,
  UI_CHIP_INACTIVE,
  UI_SUBTITLE,
  UI_TITLE,
  getPageSurface,
  getTitleAccent,
} from '../../utils/uiClasses';
import TwoPersonPoseBrowser from './TwoPersonPoseBrowser';
import { useMultiPerson } from './useMultiPerson';
import '../../styles/tool-controls.css';
import './multi-person-workflow.css';

const ProgressIndicator = lazy(() => import('../../components/ProgressIndicator'));
const VersionSwitcher = lazy(() => import('../../components/VersionSwitcher'));
const ResultActions = lazy(() => import('../../components/ResultActions'));

const MultiPersonPage: React.FC = () => {
  const { t, language } = useLanguage();
  const zh = language === 'zh-TW';
  const { theme } = useTheme();
  const { isDemoMode } = useSettings();
  const mp = useMultiPerson();
  const cancelFallback = (
    <button type="button" className={UI_BTN_SECONDARY} onClick={mp.cancel}>
      {t('generation.cancel')}
    </button>
  );
  const [uploadError, setUploadError] = useState<string | null>(null);
  const { add, validating } = useImageBatchInput(setUploadError, isDemoMode);
  const [styleExpanded, setStyleExpanded] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const replacementRef = useRef<HTMLInputElement>(null);
  const styleBrowserRef = useRef<HTMLDetailsElement>(null);
  const [replaceIndex, setReplaceIndex] = useState<number | null>(null);
  return (
    <section
      className={`multi-person-workspace ${getPageSurface(theme)}`}
      data-testid="multi-person-page"
    >
      <div className="multi-person-workflow">
        <header className="multi-person-heading">
          <h1 className={UI_TITLE}>
            {t('multi_person.title_part1')}{' '}
            <span className={getTitleAccent(theme)}>{t('multi_person.title_part2')}</span>
          </h1>
          <p className={UI_SUBTITLE}>
            {mp.selectedPose
              ? zh
                ? '上傳兩張人物照，依參考姿勢合成，保留兩人的外貌。'
                : 'Upload two portraits and follow the reference pose while preserving both identities.'
              : t('multi_person.subtitle')}
          </p>
          <Link
            to={ROUTES.COUPLE_GROUP}
            className="inline-flex min-h-11 items-center text-sm theme-ink-muted underline-offset-2 hover:underline"
          >
            {t('multi_person.link_couple_group')}
          </Link>
        </header>

        <ApiKeyNotice workspace />
        <DemoModeBanner />

        <section
          className="w-full theme-raised border theme-border rounded-2xl p-4 sm:p-5 flex flex-col gap-3"
          data-testid="multi-person-upload"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold theme-ink">
              {'1. '}
              {mp.selectedPose
                ? zh
                  ? '人物照（2 張）'
                  : 'Portraits (2 required)'
                : t('multi_person.upload_title', { min: String(mp.min), max: String(mp.max) })}
            </h2>
            <p className="text-sm theme-ink-muted">
              {t('multi_person.upload_count', { count: String(mp.files.length) })}
            </p>
          </div>

          <ul className="grid grid-cols-2 gap-3 list-none p-0 m-0">
            {Array.from({
              length: Math.max(mp.min, mp.files.length),
            }).map((_, index) => {
              const url = mp.previewUrls[index];
              return (
                <li
                  key={index}
                  className="multi-person-portrait-slot rounded-xl border theme-border bg-black/20 overflow-hidden flex flex-col"
                >
                  {(mp.selectedPose || url) && (
                    <p className="px-2 py-1 text-sm theme-ink-muted">
                      {zh ? `照片 ${index + 1}` : `Photo ${index + 1}`}
                    </p>
                  )}
                  {url ? (
                    <>
                      <img
                        src={url}
                        alt={t('multi_person.slot_alt', { n: String(index + 1) })}
                        className="w-full flex-1 object-cover min-h-0"
                      />
                      <button
                        type="button"
                        className={`${UI_BTN_SECONDARY} multi-photo-replace`}
                        aria-label={zh ? `更換照片 ${index + 1}` : `Replace photo ${index + 1}`}
                        disabled={isDemoMode || mp.loading || validating}
                        onClick={() => {
                          setReplaceIndex(index);
                          replacementRef.current?.click();
                        }}
                      >
                        {zh ? '更換照片' : 'Replace photo'}
                      </button>
                      <div className="multi-person-photo-actions">
                        <button
                          type="button"
                          className={`${UI_BTN_SECONDARY} text-sm`}
                          disabled={index === 0 || isDemoMode || mp.loading || validating}
                          onClick={() => mp.move(index, -1)}
                          aria-label={`${t('multi_person.move_left')} · ${index + 1}`}
                        >
                          ←
                        </button>
                        <button
                          type="button"
                          className={`${UI_BTN_SECONDARY} multi-person-photo-remove text-sm`}
                          disabled={isDemoMode || mp.loading || validating}
                          onClick={() => mp.removeAt(index)}
                          aria-label={`${t('multi_person.remove')} · ${index + 1}`}
                        >
                          ✕
                        </button>
                        <button
                          type="button"
                          className={`${UI_BTN_SECONDARY} text-sm`}
                          disabled={
                            index >= mp.files.length - 1 || isDemoMode || mp.loading || validating
                          }
                          onClick={() => mp.move(index, 1)}
                          aria-label={`${t('multi_person.move_right')} · ${index + 1}`}
                        >
                          →
                        </button>
                      </div>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="flex-1 text-sm theme-ink-muted hover:theme-ink"
                      disabled={isDemoMode || mp.files.length >= mp.max || mp.loading || validating}
                      onClick={() => inputRef.current?.click()}
                    >
                      {t('multi_person.add_photos')}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>

          {!isDemoMode && mp.files.length >= mp.min && mp.files.length < mp.max && (
            <button
              type="button"
              className={`${UI_BTN_SECONDARY} self-start`}
              data-testid="multi-person-add"
              disabled={mp.loading || validating}
              onClick={() => inputRef.current?.click()}
            >
              {zh ? '新增另一位人物' : 'Add another portrait'}
            </button>
          )}
          <input
            ref={replacementRef}
            type="file"
            accept="image/*"
            className="hidden"
            data-testid="multi-person-replace-file"
            disabled={mp.loading || validating}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file && replaceIndex !== null)
                add([file], () => mp.replaceAt(replaceIndex, file));
              setReplaceIndex(null);
              event.target.value = '';
            }}
          />
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            data-testid="multi-person-file"
            disabled={mp.loading || validating}
            onChange={(e) => {
              const list = Array.from(e.target.files ?? []);
              add(list.slice(0, mp.max - mp.files.length), mp.addFiles);
              e.target.value = '';
            }}
          />
        </section>

        {(mp.poseOptions.length > 0 || mp.poseId) && (
          <section
            className="w-full theme-raised border theme-border rounded-2xl p-4 sm:p-5 flex flex-col gap-3"
            data-testid="multi-person-pose"
          >
            <h2 className="text-base font-semibold theme-ink">
              {zh ? '2. 姿勢參考（選填）' : '2. Pose reference (optional)'}
            </h2>
            <TwoPersonPoseBrowser
              poses={mp.poseOptions}
              selectedId={mp.poseId}
              onSelect={mp.setPoseId}
              zh={zh}
              disabled={mp.loading || validating}
            />
            {mp.selectedPose && (
              <div className="multi-pose-selection">
                <img
                  src={publicAssetUrl(posePreview(mp.selectedPose.id))}
                  alt={zh ? mp.selectedPose.titleZh : mp.selectedPose.title}
                  className="multi-pose-preview"
                  width={128}
                  height={128}
                  loading="lazy"
                />
                <div className="multi-pose-instructions">
                  <p className="theme-ink font-semibold">
                    {zh
                      ? mp.selectedPose.titleZh
                      : mp.selectedPose.title.replace(/^Two-person pose: /, '')}
                  </p>
                  <p className="text-sm theme-ink-muted">
                    {zh
                      ? '照片 1 對應左側人物、照片 2 對應右側；前後重疊時依前、後對應。用箭頭交換順序。'
                      : 'Photo 1 maps left, photo 2 maps right. For overlapping figures, use front then back. Swap with the arrows.'}
                  </p>
                </div>
                <button
                  type="button"
                  className={`${UI_BTN_SECONDARY} multi-pose-clear`}
                  disabled={mp.loading || validating}
                  onClick={() => mp.setPoseId('')}
                >
                  {zh ? '清除姿勢' : 'Clear pose'}
                </button>
              </div>
            )}
            {mp.poseInvalid && (
              <div>
                <p role="alert" className="text-sm text-red-300">
                  {zh
                    ? '找不到雙人姿勢，請重新選擇或清除。'
                    : 'Choose another two-person pose or clear this selection.'}
                </p>
                <button
                  type="button"
                  className={UI_BTN_SECONDARY}
                  disabled={mp.loading || validating}
                  onClick={() => mp.setPoseId('')}
                >
                  {zh ? '清除姿勢' : 'Clear pose'}
                </button>
              </div>
            )}
            {mp.selectedPose && mp.files.length > 2 && (
              <p role="alert" className="text-sm text-red-300">
                {zh
                  ? '請移除多餘照片，保留兩張人物照，或清除雙人姿勢。'
                  : 'Remove extra portraits to keep two, or clear the two-person pose.'}
              </p>
            )}
          </section>
        )}

        {!mp.providerOk && (
          <p className="text-sm text-amber-200/90 text-center px-3" role="status">
            {t('multi_person.error_provider')}
          </p>
        )}

        <section className="w-full flex flex-col gap-3" data-testid="multi-person-templates">
          <h2 className="text-base font-semibold theme-ink">
            {zh ? '3. 合成風格' : '3. Composition style'}
          </h2>
          {mp.selectedTemplate && (
            <div className="multi-selected-style theme-raised theme-border">
              <img
                src={publicAssetUrl(stylePreview(mp.selectedTemplate.id))}
                alt=""
                width={64}
                height={64}
                loading="lazy"
              />
              <p className="theme-ink">{t(mp.selectedTemplate.titleKey)}</p>
            </div>
          )}
          <details
            ref={styleBrowserRef}
            className="multi-style-browser"
            open={styleExpanded}
            onToggle={(event) => setStyleExpanded(event.currentTarget.open)}
          >
            <summary className="theme-ink">
              {zh ? '選擇合成風格' : 'Choose composition style'}
            </summary>
            <ul className="grid grid-cols-2 sm:grid-cols-3 gap-3 list-none p-0 m-0">
              {styleExpanded &&
                mp.templates.map((entry) => {
                  const active = entry.id === mp.templateId;
                  return (
                    <li
                      key={entry.id}
                      className="min-w-0 theme-raised border theme-border rounded-xl overflow-hidden flex flex-col"
                    >
                      <img
                        src={publicAssetUrl(styleGalleryPreview(entry.id))}
                        alt={t(entry.thumbnailAltKey)}
                        className="w-full aspect-[4/3] object-cover"
                      />
                      <div className="p-3 flex flex-col gap-2 flex-1">
                        <p className="text-sm font-semibold theme-ink line-clamp-2">
                          {t(entry.titleKey)}
                        </p>
                        <button
                          type="button"
                          data-testid={`multi-person-template-${entry.id}`}
                          className={active ? UI_CHIP_ACTIVE : UI_CHIP_INACTIVE}
                          aria-pressed={active}
                          disabled={mp.loading || validating}
                          onClick={() => {
                            mp.setTemplateId(entry.id);
                            if (mp.selectedPose && styleBrowserRef.current) {
                              setStyleExpanded(false);
                              styleBrowserRef.current.querySelector('summary')?.focus();
                            }
                          }}
                        >
                          {active ? t('multi_person.selected') : t('multi_person.select')}
                        </button>
                      </div>
                    </li>
                  );
                })}
            </ul>
          </details>
        </section>

        <div className="multi-generation-panel">
          <p
            className="text-sm theme-ink-muted"
            role="status"
            id="multi-person-readiness"
            data-testid="multi-person-readiness"
          >
            {mp.loading
              ? t('multi_person.generating')
              : mp.poseInvalid
                ? zh
                  ? '重新選擇或清除無法使用的姿勢。'
                  : 'Choose another pose or clear the unavailable selection.'
                : mp.selectedPose && mp.files.length > 2
                  ? zh
                    ? '請保留兩張人物照。'
                    : 'Keep exactly two portraits.'
                  : mp.files.length < mp.min
                    ? zh
                      ? `再上傳 ${mp.min - mp.files.length} 張人物照。`
                      : `Add ${mp.min - mp.files.length} more portrait${mp.min - mp.files.length === 1 ? '' : 's'}.`
                    : mp.providerLimitExceeded
                      ? zh
                        ? '目前供應商無法同時處理這些參考圖，請更換供應商。'
                        : 'Choose a provider that supports this number of references.'
                      : !mp.providerOk
                        ? t('multi_person.error_provider')
                        : !mp.hasApiKey
                          ? t('multi_person.error_need_key')
                          : zh
                            ? '人物照與風格已備妥，可以生成。'
                            : 'Portraits and style are ready to generate.'}
          </p>
          <div className="multi-generation-actions">
            <CostEstimateBadge quantity={1} />
            <button
              type="button"
              data-testid="multi-person-generate"
              aria-describedby="multi-person-readiness"
              className={UI_BTN_PRIMARY}
              disabled={!mp.canGenerate || validating}
              onClick={() => void mp.generate()}
            >
              {mp.loading ? t('multi_person.generating') : t('multi_person.generate')}
            </button>
          </div>
        </div>

        {(uploadError || mp.error) && (
          <p className="text-sm text-red-300 text-center" role="alert">
            {uploadError || mp.error}
          </p>
        )}

        {mp.loading && (
          <ErrorBoundary fallback={cancelFallback}>
            <Suspense fallback={cancelFallback}>
              <ProgressIndicator
                progress={mp.progress}
                statusMessages={[t('multi_person.progress')]}
                onCancel={mp.cancel}
              />
            </Suspense>
          </ErrorBoundary>
        )}

        {mp.cancelled && (
          <p className="text-sm theme-ink-muted text-center" role="status">
            {t('generation.cancelled')}
          </p>
        )}

        {mp.resultUrl && (
          <section
            className="w-full flex flex-col gap-4 items-center"
            data-testid="multi-person-result"
          >
            <h2 className="text-base font-semibold theme-ink">{t('multi_person.result_title')}</h2>
            <fieldset disabled={mp.loading || validating} className="w-full border-0 p-0 m-0">
              <ErrorBoundary fallback={null}>
                <Suspense fallback={null}>
                  <VersionSwitcher
                    count={mp.versions.length}
                    activeIndex={mp.activeVersion}
                    onSelect={mp.selectVersion}
                    titleKey="multi_person.versions_title"
                    versionKey="multi_person.version_n"
                    testId="multi-person-versions"
                  />
                </Suspense>
              </ErrorBoundary>
            </fieldset>
            <div className="relative w-full max-w-xl">
              <img
                src={mp.resultUrl}
                alt={t('multi_person.result_alt')}
                className="w-full rounded-xl border theme-border"
                data-testid="multi-person-result-img"
              />
              {isDemoMode && (
                <span
                  className="absolute top-2 left-2 z-10 inline-flex items-center rounded-md bg-sky-500/90 px-2 py-0.5 text-xs font-semibold text-white"
                  data-testid="multi-person-result-demo-label"
                >
                  {t('demo.result_label')}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <CostEstimateBadge quantity={1} />
              <button
                type="button"
                data-testid="multi-person-regenerate"
                className={UI_BTN_SECONDARY}
                disabled={!mp.canRegenerate}
                onClick={() => void mp.regenerate()}
              >
                {t('multi_person.regenerate')}
              </button>
            </div>
            <ErrorBoundary
              fallback={
                <a
                  href={mp.resultUrl}
                  download="bloomrender-multi-person"
                  className={UI_BTN_SECONDARY}
                >
                  {zh ? '下載原圖' : 'Download original'}
                </a>
              }
            >
              <Suspense
                fallback={
                  <a
                    href={mp.resultUrl}
                    download="bloomrender-multi-person"
                    className={UI_BTN_SECONDARY}
                  >
                    {zh ? '下載原圖' : 'Download original'}
                  </a>
                }
              >
                <ResultActions
                  result={mp.resultUrl}
                  fileBaseName="bloomrender-multi-person"
                  originalUrl={mp.previewUrls[0] ?? null}
                />
              </Suspense>
            </ErrorBoundary>
          </section>
        )}
      </div>
    </section>
  );
};

export default MultiPersonPage;
