import React, { useState } from 'react';
import { useLanguage } from '../contexts/LanguageContext';
import { UI_INPUT, UI_BTN_SECONDARY } from '../utils/uiClasses';

const key = 'bloom_generation_presets_v1';
const ratios = ['1:1', '3:4', '4:3', '16:9', '9:16'] as const;
type Settings = { prompt: string; ratio: (typeof ratios)[number]; count: number };
type Preset = Settings & { name: string };
function load(): Preset[] {
  try {
    const rows = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(rows)
      ? rows
          .filter(
            (row) =>
              typeof row?.name === 'string' &&
              typeof row.prompt === 'string' &&
              ratios.includes(row.ratio) &&
              [1, 2, 3, 4].includes(row.count),
          )
          .slice(0, 20)
      : [];
  } catch {
    return [];
  }
}

export default function GenerationPresets({
  current,
  disabled,
  apply,
}: {
  current: Settings;
  disabled: boolean;
  apply: (preset: Settings) => void;
}) {
  const { language } = useLanguage();
  const zh = language === 'zh-TW';
  const [presets, setPresets] = useState(load);
  const [name, setName] = useState('');
  const [failed, setFailed] = useState(false);
  const update = (next: Preset[]) => {
    try {
      localStorage.setItem(key, JSON.stringify(next));
      setPresets(next);
      setFailed(false);
      setName('');
    } catch {
      setFailed(true);
    }
  };
  const duplicate = presets.some((p) => p.name === name.trim());
  return (
    <details className="text-sm theme-ink-soft">
      <summary className="min-h-11 cursor-pointer py-3 font-semibold">
        {zh ? '個人預設' : 'My presets'} ({presets.length}/20)
      </summary>
      <p className="mb-3 theme-ink-muted">
        {zh
          ? '提示詞、比例與張數僅存於此瀏覽器。套用時保留目前的參考圖。'
          : 'Save prompt, ratio and count in this browser. Applying a preset keeps current references.'}
      </p>
      <div className="flex flex-wrap gap-2">
        <input
          className={`${UI_INPUT} min-w-0 flex-1`}
          maxLength={48}
          disabled={disabled}
          value={name}
          aria-label={zh ? '預設名稱' : 'Preset name'}
          placeholder={zh ? '預設名稱' : 'Preset name'}
          onChange={(e) => setName(e.target.value)}
        />
        <button
          type="button"
          className={UI_BTN_SECONDARY}
          disabled={
            disabled ||
            !name.trim() ||
            !current.prompt.trim() ||
            (!duplicate && presets.length >= 20)
          }
          onClick={() =>
            update([
              { ...current, name: name.trim() },
              ...presets.filter((p) => p.name !== name.trim()),
            ])
          }
        >
          {duplicate ? (zh ? '更新預設' : 'Update preset') : zh ? '儲存預設' : 'Save preset'}
        </button>
      </div>
      {failed && (
        <p role="alert">
          {zh
            ? '無法儲存預設，請檢查瀏覽器儲存空間。'
            : 'Unable to save presets. Check browser storage.'}
        </p>
      )}
      {presets.map((p) => (
        <div key={p.name} className="flex gap-3 items-center border-b theme-border">
          <button
            type="button"
            className="min-w-0 flex-1 text-left py-3 break-words"
            disabled={disabled}
            onClick={() => apply(p)}
          >
            <strong>{p.name}</strong> · {p.ratio} × {p.count}
            <span className="block truncate theme-ink-muted">{p.prompt}</span>
          </button>
          <button
            type="button"
            className="min-h-11 underline"
            disabled={disabled}
            aria-label={(zh ? '刪除預設 ' : 'Delete preset ') + p.name}
            onClick={() => update(presets.filter((value) => value !== p))}
          >
            {zh ? '刪除' : 'Delete'}
          </button>
        </div>
      ))}
    </details>
  );
}
