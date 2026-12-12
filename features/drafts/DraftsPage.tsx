import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useLanguage } from '../../contexts/LanguageContext';
import { buildHistoryReplayState, routeForHistoryType } from '../../utils/historyReplay';
import {
  allowsDrafts,
  listDrafts,
  privacyKey,
  saveDraft,
  removeDraft,
  type Draft,
} from '../../utils/studioDrafts';
import { loadTryOnDraft, deleteTryOnDraft } from '../../utils/tryOnDraftDb';
import { UI_BTN_SECONDARY as button } from '../../utils/uiClasses';

async function read() {
  const items = await listDrafts();
  const old = await loadTryOnDraft();
  if (old && (old.person || old.references.length)) {
    const { person, references, recipe } = old;
    items.push({
      type: 'tryon',
      id: 'tryon',
      updated: old.updated ?? 0,
      options: { recipe },
      references,
      files: person ? [new File([person.blob], person.name, { type: person.blob.type })] : [],
    });
  }
  return items.sort((a, b) => b.updated - a.updated);
}
function Thumbnail({ image }: { image?: Blob }) {
  const [url, set] = useState('');
  useEffect(() => {
    if (!image) return;
    const src = URL.createObjectURL(image);
    set(src);
    return () => URL.revokeObjectURL(src);
  }, [image]);
  return url ? <img src={url} alt="" className="size-20 object-cover rounded-xl" /> : null;
}
export default function DraftsPage() {
  const { language, t } = useLanguage();
  const zh = language === 'zh-TW';
  const [items, set] = useState<Draft[]>();
  const [enabled, toggle] = useState(allowsDrafts);
  const [error, fail] = useState(false);
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const open = useCallback(
    (d: Draft, paramsOnly = false) => {
      const files = paramsOnly ? [] : d.files;
      const state = buildHistoryReplayState(d.type, d.options, undefined, d.references, files[0]);
      state.bloomHistoryReplay.draftFiles = files;
      navigate(routeForHistoryType(d.type), {
        state:
          d.type === 'editor'
            ? {
                initialFile: files[0],
                galleryPreset: paramsOnly ? { ...d.options, hotspot: null } : d.options,
                awaitUpload: !files.length,
              }
            : state,
        replace: params.has('resume'),
      });
    },
    [navigate, params],
  );
  useEffect(() => {
    let live = true;
    void read()
      .then((rows) => {
        if (!live) return;
        set(rows);
        if (params.has('resume') && rows[0]) open(rows[0]);
      })
      .catch(() => fail(true));
    return () => {
      live = false;
    };
  }, [open, params]);
  async function update(d: Draft, copy = false) {
    try {
      if (copy) {
        const name = window.prompt(zh ? '副本名稱' : 'Name this copy', d.name || '')?.trim();
        if (!name) return;
        await saveDraft({ ...d, id: crypto.randomUUID(), name, updated: Date.now() });
      } else {
        if (!window.confirm(zh ? '永久刪除此草稿？' : 'Permanently delete this draft?')) return;
        if (d.id === 'tryon') await deleteTryOnDraft();
        else await removeDraft(d.id);
      }
      set(await read());
    } catch {
      fail(true);
    }
  }
  return (
    <section className="w-full max-w-4xl py-8 space-y-5">
      <Link to="/history">← {t('history.title')}</Link>
      <h1 className="text-3xl font-bold">{t('studio.drafts')}</h1>
      <p>
        {zh
          ? '每個工具保留最近一次輸入。另存副本可保留多個版本。照片與參數只儲存在此瀏覽器。'
          : 'Each tool keeps its latest input. Save a copy to keep multiple versions. Photos and settings stay in this browser.'}
      </p>
      <label className="flex gap-2">
        <input
          type="checkbox"
          checked={enabled}
          onChange={() => {
            try {
              localStorage.setItem(privacyKey, enabled ? '1' : '0');
              toggle(!enabled);
            } catch {
              fail(true);
            }
          }}
        />
        {zh ? '自動儲存草稿' : 'Autosave drafts'}
      </label>
      {error ? (
        <p role="alert">{zh ? '無法存取本機草稿。' : 'Could not access local drafts.'}</p>
      ) : !items ? (
        <progress />
      ) : !items.length ? (
        <Link className={button} to="/workshop">
          {zh ? '尚無草稿，前往影像工作台' : 'No drafts yet. Open photo workshop'}
        </Link>
      ) : null}
      {items?.map((d) => (
        <article
          key={d.id}
          className="flex flex-wrap gap-3 items-center py-4 border-t border-current/20"
        >
          <Thumbnail image={d.files[0] || d.references?.[0]?.blob} />
          <div className="flex-1 min-w-40 break-words">
            <h2 className="font-bold">
              {d.name || d.files[0]?.name || String(d.options.prompt || '').slice(0, 60)}
            </h2>
            <small>
              {t(d.type === 'id-batch' ? 'batch.title' : 'history.type.' + d.type)}{' '}
              {d.updated ? new Date(d.updated).toLocaleString() : ''}
            </small>
          </div>
          <div className="flex flex-wrap gap-2">
            <button className={button} onClick={() => open(d)}>
              {zh ? '繼續' : 'Resume'}
            </button>
            <button className={button} onClick={() => open(d, true)}>
              {zh ? '套用至新照片' : 'Use on new photo'}
            </button>
            <button className={button} onClick={() => void update(d, true)}>
              {zh ? '另存副本' : 'Save copy'}
            </button>
            <button className={button} onClick={() => void update(d)}>
              {zh ? '刪除' : 'Delete'}
            </button>
          </div>
        </article>
      ))}
    </section>
  );
}
