/**
 * @license
 * SPDX-License-Identifier: MIT
 *
 * Generic result display component for generate pages.
 */

import React from 'react';
import ContinueWithImage from './ContinueWithImage';
import { useLanguage } from '../contexts/LanguageContext';
import { useSettings } from '../contexts/SettingsContext';
import { useDisplayResult } from '../hooks/useDisplayResult';
import DemoModeBanner from './DemoModeBanner';
import ResultActions from './ResultActions';
import ResultImage from './ResultImage';
import { UI_BTN_SECONDARY, UI_CARD } from '../utils/uiClasses';

interface GenericResultProps {
  result: string;
  /** Input / before image URL for compare + branded cards. */
  originalUrl?: string | null;
  onAgain: () => void;
  hideAgain?: boolean;
  onEditInEditor?: () => void;
  paramsTitleKey?: string;
  params?: Array<{ labelKey: string; value: string | React.ReactNode }>;
  editKey?: string;
  againKey?: string;
  fileBaseName?: string;
  className?: string;
  /** Optional “用同款” remix URL for share-card QR + copy link. */
  remixUrl?: string;
}

const GenericResult: React.FC<GenericResultProps> = ({
  result,
  originalUrl,
  onAgain,
  hideAgain = false,
  onEditInEditor,
  paramsTitleKey,
  params = [],
  editKey = 'start.idphoto_edit',
  againKey = 'start.idphoto_again',
  fileBaseName = 'bloomrender-result',
  className = '',
  remixUrl,
}) => {
  const { t } = useLanguage();
  const { isDemoMode } = useSettings();
  const { displayResult, onEnhanced } = useDisplayResult(result);

  return (
    <div className={`flex flex-col items-center gap-6 w-full max-w-2xl mx-auto ${className}`}>
      {isDemoMode && <DemoModeBanner />}
      <div className="relative w-full rounded-xl overflow-hidden border-2 theme-border p-2 theme-raised">
        {/* Demo compact badge lives inside ResultImage (offsets 原圖 when comparing). */}
        <ResultImage resultUrl={displayResult} originalUrl={originalUrl} />
      </div>

      <ResultActions
        result={displayResult}
        originalUrl={originalUrl}
        fileBaseName={fileBaseName}
        onEnhanced={onEnhanced}
        remixUrl={remixUrl}
        extraActions={
          <>
            {onEditInEditor && (
              <button type="button" onClick={onEditInEditor} className={UI_BTN_SECONDARY}>
                {t(editKey)}
              </button>
            )}
            {!hideAgain && (
              <button type="button" onClick={onAgain} className={UI_BTN_SECONDARY}>
                {t(againKey)}
              </button>
            )}
          </>
        }
      />

      <ContinueWithImage image={displayResult} />
      {params.length > 0 && paramsTitleKey && (
        <div className={`w-full p-6 ${UI_CARD}`}>
          <h3 className="text-xl font-semibold theme-ink mb-4">{t(paramsTitleKey)}</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {params.map((param, idx) => (
              <div key={idx}>
                <span className="block text-sm font-medium theme-ink-muted tracking-normal">
                  {t(param.labelKey)}
                </span>
                <span className="text-base theme-ink-soft leading-relaxed">
                  {typeof param.value === 'string' ? param.value : param.value}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default GenericResult;
