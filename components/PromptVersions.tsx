import { useEffect, useState } from 'react';
import { useLanguage } from '../contexts/LanguageContext';
import { UI_BTN_SECONDARY, UI_INPUT } from '../utils/uiClasses';

const key = 'bloom.promptVersions.v1';
interface Version {
  date: number;
  prompt: string;
  negative: string;
  name: string;
}
function read(): Version[] {
  try {
    const rows = JSON.parse(localStorage.getItem(key) || '[]');
    return rows
      .filter(
        (v: Version) =>
          Number.isFinite(v.date) &&
          [v.name, v.prompt, v.negative].every((s) => typeof s === 'string'),
      )
      .slice(0, 50);
  } catch {
    return [];
  }
}
export default function PromptVersions({
  prompt,
  negative,
  restore,
}: {
  prompt: string;
  negative: string;
  restore: (prompt: string, negative: string) => void;
}) {
  const zh = useLanguage().language === 'zh-TW';
  const [rows, setRows] = useState(read);
  useEffect(() => {
    const refresh = (event: StorageEvent) => {
      if (!event.key || event.key === key) setRows(read());
    };
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, []);
  const [name, setName] = useState('');
  const [error, setError] = useState(false);
  const save = (mutate: (latest: Version[]) => Version[]) => {
    try {
      const updates = mutate(read());
      if (updates.length > 50) throw new Error('Version limit');
      localStorage.setItem(key, JSON.stringify(updates));
      setRows(updates);
      setError(false);
    } catch {
      setError(true);
    }
  };
  return (
    <details className="border-t theme-border py-3">
      <summary className="cursor-pointer font-semibold">
        {zh ? '本機提示詞版本' : 'Local prompt versions'} · {rows.length}/50
      </summary>
      <div className="flex flex-wrap gap-2 py-3">
        <input
          className={UI_INPUT}
          aria-label={zh ? '版本名稱' : 'Version name'}
          placeholder={zh ? '版本名稱' : 'Version name'}
          value={name}
          maxLength={60}
          onChange={(e) => setName(e.target.value)}
        />
        <button
          type="button"
          className={UI_BTN_SECONDARY}
          disabled={!prompt.trim() || rows.length >= 50}
          onClick={() =>
            save((latest) => [{ date: Date.now(), name: name.trim(), prompt, negative }, ...latest])
          }
        >
          {zh ? '儲存提示詞與排除條件' : 'Save prompt and exclusions'}
        </button>
      </div>
      {error && <p role="alert">{zh ? '無法儲存版本' : 'Could not save versions'}</p>}
      {rows.map((row) => (
        <div className="border-t theme-border py-2 space-y-2" key={row.date}>
          <strong>
            {row.name} · {new Date(row.date).toLocaleString(zh ? 'zh-TW' : 'en')}
          </strong>
          <p className="whitespace-pre-wrap break-words">{row.prompt}</p>
          {row.negative && (
            <p className="theme-ink-muted">
              {zh ? '避免' : 'Avoid'} · {row.negative}
            </p>
          )}
          <button
            type="button"
            className={UI_BTN_SECONDARY}
            onClick={() => restore(row.prompt, row.negative)}
          >
            {zh ? '還原版本' : 'Restore version'}
          </button>
          <button
            type="button"
            className={UI_BTN_SECONDARY}
            onClick={() => save((latest) => latest.filter((item) => item.date !== row.date))}
          >
            {zh ? '刪除版本' : 'Delete version'}
          </button>
        </div>
      ))}
    </details>
  );
}
