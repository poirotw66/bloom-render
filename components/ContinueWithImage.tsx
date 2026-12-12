import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ROUTES } from '../constants/routes';
import { useLanguage } from '../contexts/LanguageContext';
import { useSettings } from '../contexts/SettingsContext';
import { validateImageUploadMessage } from '../utils/imageValidation';
import { dataURLtoFile } from '../utils/fileUtils';
import { UI_BTN_SECONDARY } from '../utils/uiClasses';

export default function ContinueWithImage({
  image,
  afterNavigate,
}: {
  image: string | Blob;
  afterNavigate?: () => void;
}) {
  const { language, t } = useLanguage();
  const { isDemoMode } = useSettings();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const zh = language === 'zh-TW';
  const tools = [
    [ROUTES.LAYERS, t('history.type.layers')],
    [ROUTES.QUALITY, t('history.type.quality')],
    [ROUTES.CONVERT, t('history.type.convert')],
    [ROUTES.FLOWS, t('history.type.flows')],
    [ROUTES.WORKSHOP, t('history.type.workshop')],
    [ROUTES.ENHANCE, t('enhance.title')],
    ...(isDemoMode
      ? []
      : [
          [ROUTES.TRY_ON, t('history.type.tryon')],
          [ROUTES.RESTORE, t('restore.title')],
        ]),
  ].filter(([path]) => path !== pathname);
  if (!tools.length) return null;
  const send = async (path: string) => {
    setBusy(true);
    setError(null);
    try {
      const file =
        typeof image === 'string'
          ? dataURLtoFile(image, 'result.png')
          : new File([image], 'result.png', { type: image.type });
      const message = await validateImageUploadMessage(file, t);
      if (message) return setError(message);
      navigate(path, { state: { toolImage: file } });
      afterNavigate?.();
    } catch {
      setError(t('result.action_failed'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <details className="w-full text-sm theme-ink-soft">
      <summary className="min-h-11 py-3 cursor-pointer font-semibold">
        {zh ? '接著使用其他工具' : 'Continue in another tool'}
      </summary>
      <div className="flex flex-wrap gap-2">
        {tools.map(([path, label]) => (
          <button
            key={path}
            type="button"
            className={UI_BTN_SECONDARY}
            disabled={busy}
            onClick={() => void send(path)}
          >
            {label}
          </button>
        ))}
      </div>
      {error && <p role="alert">{error}</p>}
    </details>
  );
}
