import PromptVersions from './PromptVersions';
import { useState, useEffect, useRef } from 'react';
import { useLanguage } from '../contexts/LanguageContext';
import { useSettings } from '../contexts/SettingsContext';
import { generateOptimizedPrompt } from '../services/gemini/optimizePrompt';
import { formatApiErrorMessage } from '../services/gemini/shared';
import { UI_INPUT, UI_BTN_PRIMARY, UI_BTN_SECONDARY } from '../utils/uiClasses';

const fields = [
  [
    'Framing',
    '構圖',
    ['Close-up', '特寫'],
    ['Half-body portrait', '半身人像'],
    ['Full-length portrait', '全身人像'],
    ['Wide establishing shot', '環境廣角'],
  ],
  [
    'Lens',
    '鏡頭',
    ['24 mm', '24 mm'],
    ['35 mm', '35 mm'],
    ['50 mm', '50 mm'],
    ['85 mm', '85 mm'],
    ['135 mm', '135 mm'],
  ],
  [
    'Aperture',
    '光圈',
    ['f/1.4', 'f/1.4'],
    ['f/2.8', 'f/2.8'],
    ['f/5.6', 'f/5.6'],
    ['f/11', 'f/11'],
  ],
  [
    'Lighting',
    '光線',
    ['Soft window light', '柔和窗光'],
    ['Golden hour backlight', '黃金時刻逆光'],
    ['Studio softbox', '棚拍柔光箱'],
    ['Neon rim light', '霓虹輪廓光'],
  ],
  [
    'Depth of field',
    '景深',
    ['Shallow focus, soft bokeh', '淺景深、柔和散景'],
    ['Deep focus', '深景深'],
  ],
  [
    'Color',
    '色調',
    ['Warm film grain', '暖色底片顆粒'],
    ['Natural color', '自然色彩'],
    ['Cool cinematic tones', '冷調電影感'],
    ['High contrast monochrome', '高反差黑白'],
  ],
] as const;

interface Props {
  prompt: string;
  onApply: (text: string) => void;
  reference?: File | null;
  disabled?: boolean;
}

export default function PromptAssistant({ prompt, onApply, reference, disabled }: Props) {
  const { language, t } = useLanguage();
  const zh = language === 'zh-TW';
  const settings = useSettings();
  const [controls, setControls] = useState<Record<string, string>>({});
  const [exclude, setExclude] = useState('');
  const [draft, setDraft] = useState<{ source: string; text: string }>();
  const [include, setInclude] = useState<File>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  const extras = fields
    .map(([name, , ...options]) => options.find(([en]) => en === controls[name])?.[zh ? 1 : 0])
    .filter(Boolean);
  const body = draft?.source === prompt ? draft.text : prompt;
  const preview = [
    body.trim(),
    extras.join(zh ? '、' : ', '),
    exclude.trim() && (zh ? '避免出現：' : 'Avoid ') + exclude.trim(),
  ]
    .filter(Boolean)
    .join('\n');
  const sendReference = !!reference && reference === include;
  const optimize = async () => {
    const controller = new AbortController();
    request.current = controller;
    setError('');
    setBusy(true);
    try {
      const text = await generateOptimizedPrompt(
        preview,
        sendReference ? reference : undefined,
        settings.toServiceSettings(controller.signal),
        'creative',
      );
      if (controller.signal.aborted) return;
      if (text === preview)
        setError(
          zh ? '未取得新的建議，已保留原稿。' : 'No new suggestion. Your draft is unchanged.',
        );
      else {
        setDraft({ source: prompt, text });
        setControls({});
        setExclude('');
      }
    } catch (err) {
      if (!controller.signal.aborted) setError(formatApiErrorMessage(err, t));
    } finally {
      if (request.current === controller) setBusy(false);
    }
  };
  const reset = () => {
    setDraft(undefined);
    setControls({});
    setExclude('');
    setError('');
    setInclude(undefined);
  };
  return (
    <section className="text-sm py-4 space-y-3">
      <p className="theme-ink-muted">
        {zh
          ? '先在本機預覽攝影參數及排除條件，套用後再生成。'
          : 'Preview photography settings and exclusions locally. Apply when ready to generate.'}
      </p>
      <fieldset disabled={disabled || busy} className="min-w-0 space-y-3">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {fields.map(([name, label, ...options]) => (
            <label key={name}>
              {zh ? label : name}
              <select
                className={UI_INPUT}
                value={controls[name] ?? ''}
                onChange={(e) => setControls({ ...controls, [name]: e.target.value })}
              >
                <option value="">{zh ? '不指定' : 'Automatic'}</option>
                {options.map(([en, tw]) => (
                  <option key={en} value={en}>
                    {zh ? tw : en}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
        <label className="block">
          {zh ? '避免出現' : 'Exclude'}
          <input
            className={UI_INPUT}
            placeholder={zh ? '例：浮水印、文字' : 'e.g. watermarks, lettering'}
            value={exclude}
            onChange={(e) => setExclude(e.target.value)}
          />
        </label>
        <label className="block">
          {zh ? '提示詞草稿' : 'Prompt draft'}
          <textarea
            rows={4}
            className={UI_INPUT}
            value={body}
            onChange={(e) => setDraft({ source: prompt, text: e.target.value })}
          />
        </label>
        {preview !== body && (
          <div className="theme-surface p-3 rounded-xl">
            <strong>{zh ? '套用預覽' : 'Preview'}</strong>
            <p className="whitespace-pre-wrap break-words">{preview}</p>
          </div>
        )}
        <PromptVersions
          prompt={[body.trim(), extras.join(zh ? '、' : ', ')].filter(Boolean).join('\n')}
          negative={exclude}
          restore={(text, negative) => {
            setControls({});
            setDraft({ source: prompt, text });
            setExclude(negative);
          }}
        />
        {settings.imageProvider === 'gemini' && (
          <div className="space-y-2">
            <p className="theme-ink-muted">
              {zh
                ? 'AI 改寫會把預覽文字傳至 Gemini，可能額外計費，不含在圖片預算內。'
                : 'AI rewriting sends the preview text to Gemini. Additional charges fall outside the image budget.'}
            </p>
            {reference && (
              <label className="block">
                <input
                  type="checkbox"
                  checked={sendReference}
                  onChange={(e) => setInclude(e.target.checked ? reference : undefined)}
                />{' '}
                {zh
                  ? '也傳送參考圖以分析光線和風格'
                  : 'Also send the reference to analyze lighting and style'}
              </label>
            )}
            <button
              className={UI_BTN_SECONDARY}
              type="button"
              disabled={!preview.trim() && !sendReference}
              onClick={() => void optimize()}
            >
              {zh ? '請 Gemini 改寫預覽' : 'Rewrite preview with Gemini'}
            </button>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <button
            className={UI_BTN_PRIMARY}
            type="button"
            disabled={!preview.trim() || preview === prompt}
            onClick={() => {
              onApply(preview);
              reset();
            }}
          >
            {zh ? '套用至提示詞' : 'Apply to prompt'}
          </button>
          <button className={UI_BTN_SECONDARY} type="button" onClick={reset}>
            {zh ? '重設預覽' : 'Reset preview'}
          </button>
        </div>
      </fieldset>
      {busy && (
        <button type="button" className={UI_BTN_SECONDARY} onClick={() => request.current?.abort()}>
          {zh ? '取消改寫' : 'Cancel rewrite'}
        </button>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
