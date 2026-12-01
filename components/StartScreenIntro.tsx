/**
 * @license
 * SPDX-License-Identifier: MIT
 */
import React from 'react';
import { useLocation } from 'react-router-dom';
import { useLanguage } from '../contexts/LanguageContext';
import { UI_TITLE } from '../utils/uiClasses';

export default function StartScreenIntro() {
  const { t } = useLanguage();
  const location = useLocation();
  return (
    <>
      <header className="w-full max-w-4xl">
        <h1 className={UI_TITLE}>{t('start.tab_generate')}</h1>
      </header>
      {(location.state as { remixReady?: boolean } | null)?.remixReady && (
        <p
          className="w-full max-w-2xl text-sm theme-ink rounded-xl border theme-border theme-raised px-4 py-3"
          role="status"
          data-testid="remix-ready-banner"
        >
          {t('viral.remix_ready')}
        </p>
      )}
    </>
  );
}
