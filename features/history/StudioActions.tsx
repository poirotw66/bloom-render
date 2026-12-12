import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { UI_BTN_SECONDARY } from '../../utils/uiClasses';
import { importHistory } from '../../hooks/useHistory';

export default function StudioActions({ zh }: { zh: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  async function restore(file: File) {
    setBusy(true);
    setStatus('');
    try {
      const { readHistoryArchive } = await import('../../utils/historyArchive');
      const { items, labels } = await readHistoryArchive(file);
      await importHistory(items, labels);
      setStatus(
        zh
          ? '已新增 ' + items.length + ' 件作品。'
          : 'Added ' + items.length + (items.length === 1 ? ' work.' : ' works.'),
      );
    } catch {
      setStatus(
        zh
          ? '匯入失敗，請檢查備份格式、檔案大小與瀏覽器可用空間。'
          : 'Import failed. Check the backup format, size and available browser storage.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex flex-wrap gap-3 items-center">
      <Link className={UI_BTN_SECONDARY} to="/vault">
        {zh ? '儲存與同步' : 'Storage and sync'}
      </Link>
      <Link className={UI_BTN_SECONDARY} to="/drafts">
        {zh ? '草稿' : 'Drafts'}
      </Link>
      <input
        type="file"
        ref={input}
        hidden
        accept=".zip,application/zip"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void restore(file);
        }}
      />
      <button className={UI_BTN_SECONDARY} disabled={busy} onClick={() => input.current?.click()}>
        {busy ? (zh ? '匯入中…' : 'Importing…') : zh ? '匯入備份' : 'Import backup'}
      </button>
      <span className="text-sm theme-ink-muted">
        {zh
          ? '大型匯出會分成多個 ZIP，請允許多檔下載。每卷最多 512 MiB，逐一匯入會新增副本。'
          : 'Allow multiple downloads for large exports. Import each ZIP (up to 512 MiB) separately as copies.'}
      </span>
      <span role="status">{status}</span>
    </div>
  );
}
