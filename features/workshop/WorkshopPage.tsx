import { useResumableBatch } from './useResumableBatch';
import React, { useState, useEffect, useRef } from 'react';
import { openSettingsPanel } from '../../utils/settingsPanel';
import { formatApiErrorMessage } from '../../services/gemini/shared';
import { Link, useSearchParams } from 'react-router-dom';
import { useLanguage } from '../../contexts/LanguageContext';
import { useSettings } from '../../contexts/SettingsContext';
import { useImageBatchInput } from '../../hooks/useImageInput';
import { useHistoryReplay, fileFromSourceUrl } from '../../hooks/useHistoryReplay';
import { useToolImage } from '../../hooks/useToolImage';
import { useStudioDraft } from '../../hooks/useStudioDraft';
import { downloadBatchWithZipFallback } from '../../utils/downloadHelpers';
import { publicAssetUrl } from '../../utils/publicAsset';
import CompareSlider from '../../components/CompareSlider';
import ContinueWithImage from '../../components/ContinueWithImage';
import { step, tools, instructions, parseSteps, type Step, type Tool } from './workflow';
import StepPanel from './StepPanel';
import './workshop.css';

const presetKey = 'bloom.workflows.v1';
type Recipe = { name: string; steps: Step[] };
function loadPresets(): Recipe[] {
  try {
    return JSON.parse(localStorage.getItem(presetKey) || '[]').map((r: Recipe) => ({
      name: String(r.name),
      steps: parseSteps(r.steps),
    }));
  } catch {
    return [];
  }
}
function Preview({ file, mask, result }: { file: File; mask?: Step; result?: string }) {
  const [src, set] = useState('');
  useEffect(() => {
    const url = URL.createObjectURL(file);
    set(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  if (!src) return null;
  if (result)
    return (
      <CompareSlider
        originalUrl={src}
        currentUrl={result}
        imageClassName="max-h-[55vh] max-w-full object-contain"
      />
    );
  return (
    <div className="relative inline-block">
      <img src={src} alt={file.name} className="max-h-[52vh] max-w-full" />
      {mask && (
        <span
          className="absolute border-2 border-white bg-rose-500/40"
          style={{
            left: mask.x + '%',
            top: mask.y + '%',
            width: mask.width + '%',
            height: mask.height + '%',
          }}
        />
      )}
    </div>
  );
}
export default function WorkshopPage() {
  const { t, language } = useLanguage();
  const zh = language === 'zh-TW',
    l = (en: string, tw: string) => (zh ? tw : en);
  const settings = useSettings();
  const [params] = useSearchParams();
  const initial = params.get('tool') as Tool;
  const [steps, setSteps] = useState<Step[]>(() => [
    step(Object.hasOwn(tools, initial) ? initial : 'crop'),
  ]);
  const [active, select] = useState(0);
  const [files, setFiles] = useState<File[]>([]);
  const [reference, choose] = useState<File>();
  const [error, fail] = useState<string | null>(null);
  const [recipes, store] = useState(loadPresets);
  const [mobile, setMobile] = useState(() => matchMedia('(max-width:760px)').matches);
  useEffect(() => {
    const media = matchMedia('(max-width:760px)');
    const update = () => setMobile(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  const sheet = useRef<HTMLDialogElement>(null);
  const input = useImageBatchInput(fail, 'workshop');
  const current = steps[active];
  const ai = steps.filter((s) => instructions[s.tool]).length;
  const needsSetup = !!ai && (settings.isDemoMode || !settings.effectiveApiKey.trim());
  const identity = steps.some((s) => s.tool === 'model') ? reference : undefined;
  const batch = useResumableBatch(files, steps, identity, settings.toServiceSettings(), fail, zh);
  const busy = batch.isProcessing;
  const refs = identity
    ? [{ role: 'person' as const, blob: identity, name: identity.name }]
    : undefined;
  useStudioDraft('workshop', { steps }, files, !settings.isDemoMode, refs);
  useToolImage((f) => setFiles([f]));
  useHistoryReplay((p) => {
    if (p.type !== 'workshop') return;
    try {
      setSteps(parseSteps(p.options?.steps));
    } catch {
      fail(l('Invalid workflow', '流程格式錯誤'));
      return;
    }
    const ref = p.references?.find((r) => r.role === 'person');
    if (ref) choose(new File([ref.blob], ref.name, { type: ref.blob.type }));
    if (p.draftFiles) setFiles(p.draftFiles);
    else if (p.sourceBlob)
      setFiles([new File([p.sourceBlob], 'source.png', { type: p.sourceBlob.type })]);
    else if (p.sourceUrl)
      void fileFromSourceUrl(p.sourceUrl)
        .then((f) => setFiles([f]))
        .catch(() => fail(t('result.action_failed')));
  });
  function save(list: Recipe[]) {
    try {
      localStorage.setItem(presetKey, JSON.stringify(list));
      store(list);
    } catch {
      fail(t('result.action_failed'));
    }
  }
  function edit(next: Step) {
    setSteps(steps.map((s, i) => (i === active ? next : s)));
  }
  const controls = (
    <StepPanel value={current} update={edit} zh={zh} reference={identity} choose={choose} />
  );
  const invalid = steps.some((s) => ['watermark', 'brand'].includes(s.tool) && !s.text.trim());
  const results = batch.results;
  const download = () =>
    downloadBatchWithZipFallback({
      sources: results.map((r) => r.blob ?? r.result),
      format: 'png',
      itemFileName: (i) => 'Bloom-' + (i + 1) + '.png',
      zipFileName: 'Bloom.zip',
    }).catch(() => fail(t('result.action_failed')));
  return (
    <section className="workshop">
      <header>
        <div>
          <h1>{t('history.type.workshop')}</h1>
          <p>
            {l(
              'One workflow for up to 12 photos. Steps run in order.',
              '一次處理最多 12 張照片，依序執行每個步驟。',
            )}
          </p>
        </div>
        <Link to="/drafts">{t('studio.drafts')} ↗</Link>
      </header>
      <div className="ws-row">
        <Link to="/flows">{t('history.type.flows')} ↗</Link>
        {batch.saved && (
          <>
            <button
              onClick={() => {
                const j = batch.saved!;
                setFiles(j.files);
                setSteps(j.steps);
                choose(j.identity);
                select(0);
                batch.restore();
              }}
            >
              {l('Load interrupted batch', '載入中斷的工作')}
            </button>
            <button onClick={batch.reset}>{l('Discard checkpoint', '丟棄進度')}</button>
          </>
        )}
      </div>
      <div className="ws-grid">
        <div>
          <fieldset disabled={busy}>
            <div className="ws-stage">
              {files.length ? (
                <Preview
                  file={files[0]}
                  mask={!active && current.tool === 'remove' ? current : undefined}
                />
              ) : (
                <img
                  className="ws-example"
                  alt={l('Travel sample', '旅拍範例')}
                  src={publicAssetUrl('examples/travel-1.webp')}
                />
              )}
            </div>
            <div className="ws-row">
              <label className="ws-upload">
                {l('Add photos', '加入照片')}
                <input
                  type="file"
                  accept="image/jpeg,image/webp,image/png"
                  multiple
                  className="sr-only"
                  onChange={(e) => {
                    const list = Array.from(e.target.files || []);
                    e.target.value = '';
                    if (list.length + files.length > 12)
                      return fail(l('Limit: 12 photos', '最多 12 張'));
                    input.add(list, (f) => {
                      batch.reset();
                      setFiles((old) => [...old, ...f].slice(0, 12));
                    });
                  }}
                />
              </label>
              {!files.length ? (
                <button
                  onClick={() =>
                    void fileFromSourceUrl(publicAssetUrl('examples/travel-1.webp'), 'Bloom.webp')
                      .then((f) => setFiles([f]))
                      .catch(() => fail(t('result.action_failed')))
                  }
                >
                  {l('Use example', '使用範例')}
                </button>
              ) : (
                <button
                  onClick={() => {
                    setFiles([]);
                    choose(undefined);
                    batch.reset();
                  }}
                >
                  {l('Clear photos', '清除照片')}
                </button>
              )}
            </div>
            <div className="ws-row">
              {files.map((f, i) => (
                <button
                  key={i}
                  onClick={() => {
                    if (files.length === 1) choose(undefined);
                    setFiles(files.filter((_, j) => j !== i));
                    batch.reset();
                  }}
                >
                  {f.name} ×
                </button>
              ))}
            </div>
          </fieldset>
        </div>
        <fieldset disabled={busy} className="ws-panel">
          <h2>{l('Workflow', '處理流程')}</h2>
          <div className="ws-row">
            {steps.map((s, i) => (
              <button key={i} aria-pressed={active === i} onClick={() => select(i)}>
                {i + 1}. {tools[s.tool][+zh]}
              </button>
            ))}
          </div>
          <div className="ws-row">
            <button
              disabled={steps.length >= 10}
              onClick={() => {
                select(steps.length);
                setSteps([...steps, step('color')]);
              }}
            >
              + {l('Add step', '新增步驟')}
            </button>
            {active > 0 && (
              <button
                onClick={() => {
                  const copy = [...steps];
                  copy.splice(active, 1);
                  copy.splice(active - 1, 0, current);
                  setSteps(copy);
                  select(active - 1);
                }}
              >
                {l('Move earlier', '往前移')}
              </button>
            )}
            {steps.length > 1 && (
              <button
                onClick={() => {
                  select(Math.max(0, active - 1));
                  setSteps(steps.filter((_, i) => i !== active));
                }}
              >
                {l('Remove step', '移除步驟')}
              </button>
            )}
          </div>
          {!mobile && <div className="ws-desktop ws-options">{controls}</div>}
          <button className="ws-mobile" onClick={() => sheet.current?.showModal()}>
            {l('Configure step', '設定步驟')} · {tools[current.tool][+zh]}
          </button>
          <dialog
            aria-label={l('Configure step', '設定步驟')}
            ref={sheet}
            onClick={(e) => {
              if (e.target === sheet.current) sheet.current.close();
            }}
          >
            <div className="ws-options">
              {mobile && controls}
              <button onClick={() => sheet.current?.close()}>{l('Done', '完成')}</button>
            </div>
          </dialog>
          <details>
            <summary>
              {l('Saved workflows', '已儲存流程')} ({recipes.length})
            </summary>
            <button
              onClick={() => {
                const name = prompt(l('Workflow name', '流程名稱'))?.trim();
                if (name) save([{ name, steps }, ...recipes.filter((r) => r.name !== name)]);
              }}
            >
              {l('Save settings as preset', '另存設定')}
            </button>
            {recipes.map((r) => (
              <div key={r.name} className="ws-row">
                <button
                  onClick={() => {
                    select(0);
                    setSteps(r.steps);
                  }}
                >
                  {r.name}
                </button>
                <button
                  aria-label={l('Delete ', '刪除') + r.name}
                  onClick={() => save(recipes.filter((x) => x !== r))}
                >
                  ×
                </button>
              </div>
            ))}
          </details>
        </fieldset>
      </div>
      <div className="ws-run">
        <div aria-live="polite">
          {busy ? (
            batch.progress.completed + ' / ' + batch.progress.total
          ) : invalid ? (
            l('Enter signature text', '請輸入品牌文字')
          ) : ai ? (
            needsSetup ? (
              <button onClick={openSettingsPanel}>
                {l('Connect an AI provider', '設定 AI 服務')}
              </button>
            ) : (
              l('Paid AI calls: ', '付費 AI 請求：') +
              ai * files.length +
              ' · ' +
              settings.imageProvider
            )
          ) : (
            l('On device · No AI charges', '本機處理 · 無 AI 費用')
          )}
        </div>
        {busy ? (
          <button onClick={batch.cancel}>{l('Cancel', '取消')}</button>
        ) : (
          <button
            className="ws-primary"
            disabled={!files.length || input.validating || invalid || needsSetup}
            onClick={() => {
              fail(null);
              batch.run();
            }}
          >
            {batch.canResume
              ? l('Restart all steps', '全部重新執行')
              : l('Run workflow', '執行流程')}{' '}
            ({files.length})
          </button>
        )}
      </div>
      {batch.canResume && !busy && (
        <button disabled={needsSetup} onClick={() => batch.run(true)}>
          {l('Retry unfinished only', '只重試未完成項目')} · {batch.paid} AI
        </button>
      )}
      {error && <p role="alert">{error}</p>}
      {batch.errors.map((r) => (
        <p role="alert" key={r.index}>
          {r.file.name} · {formatApiErrorMessage(r.error, t, 'workshop')}
        </p>
      ))}
      {batch.cancelled && <p>{l('Cancelled', '已取消')}</p>}
      {!!results.length && (
        <>
          <button onClick={() => void download()}>{l('Download ZIP', '下載 ZIP')}</button>
          <div className="ws-results">
            {results.map((r) => (
              <article key={r.index}>
                <Preview file={r.file} result={r.result} />
                <a
                  href={r.result}
                  download={
                    'Bloom-' +
                    (r.index + 1) +
                    '.' +
                    (r.blob?.type ?? r.result.split(';')[0]).split('/')[1]
                  }
                >
                  {l('Download', '下載')} · {r.file.name}
                </a>
                <ContinueWithImage image={r.blob ?? r.result} />
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
