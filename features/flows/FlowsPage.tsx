import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../../contexts/LanguageContext';
import { useSettings } from '../../contexts/SettingsContext';
import { useToolImage } from '../../hooks/useToolImage';
import { useImageBatchInput } from '../../hooks/useImageInput';
import { useHistoryReplay } from '../../hooks/useHistoryReplay';
import { checkpoint, persistCheckpoint } from '../../utils/checkpoints';
import { triggerBlobDownload } from '../../utils/imageExport';
import { downloadBatchWithZipFallback } from '../../utils/downloadHelpers';
import { dataURLtoFile } from '../../utils/fileUtils';
import { lookupImagePriceUsd } from '../../constants/imagePricing';
import { addToHistory } from '../../hooks/useHistory';
import { buildHistoryOptions } from '../../utils/historyOptions';
import { trackControlledTask } from '../../hooks/useTaskActivity';
import { tools, runWorkflow, step, instructions, type Tool } from '../workshop/workflow';
import StepPanel from '../workshop/StepPanel';
import {
  execute,
  pathTo,
  invalidate,
  template,
  parseGraph,
  type Project,
  type Node,
} from './graph';
import '../workshop/workshop.css';
import './flows.css';
function Photo({ file }: { file: File }) {
  const [url, set] = useState('');
  useEffect(() => {
    const u = URL.createObjectURL(file);
    set(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  return <img alt={file.name} src={url || undefined} />;
}
export default function FlowsPage() {
  const { language, t } = useLanguage(),
    zh = language === 'zh-TW',
    l = (en: string, tw: string) => (zh ? tw : en);
  const settings = useSettings();
  const [project, set] = useState<Project>({ nodes: template(), outputs: {} });
  const { nodes, source, outputs, reference } = project;
  const [active, select] = useState(0),
    [ready, init] = useState(false),
    [busy, setBusy] = useState(false);
  const [error, fail] = useState<string | null>(null);
  const [expanded, toggle] = useState(() => !matchMedia('(max-width:750px)').matches);
  const task = useRef<AbortController | null>(null);
  const incoming = useRef(false);
  const input = useImageBatchInput(fail, 'flows');
  function replace(nodes: Node[], file = source, ref?: File) {
    set({ nodes, source: file, outputs: {}, reference: ref });
    select(0);
    fail(null);
  }
  useToolImage((file) => {
    incoming.current = true;
    replace(nodes, file);
  });
  useHistoryReplay((p) => {
    if (p.type === 'flows') {
      incoming.current = true;
      const ref = p.references?.find((r) => r.role === 'person');
      try {
        replace(
          parseGraph(p.options?.nodes),
          p.sourceBlob
            ? new File([p.sourceBlob], 'original.png', { type: p.sourceBlob.type })
            : undefined,
          ref ? new File([ref.blob], ref.name, { type: ref.blob.type }) : undefined,
        );
      } catch {
        fail(t('result.action_failed'));
      }
    }
  });
  useEffect(() => {
    let live = true;
    void checkpoint<Project>('flows')
      .then((saved) => {
        if (live && saved && !incoming.current) {
          select(0);
          set({ ...saved, nodes: parseGraph(saved.nodes) });
        }
      })
      .catch(() => fail(t('result.action_failed')))
      .finally(() => {
        if (live) init(true);
      });
    return () => {
      live = false;
      task.current?.abort();
    };
  }, [t]);
  useEffect(() => {
    if (ready) void persistCheckpoint('flows', project);
  }, [ready, project]);
  const current = nodes[active];
  function edit(n: Node) {
    const next = nodes.slice();
    next[active] = n;
    set((prev) => ({ ...prev, nodes: next, outputs: invalidate(next, prev.outputs, active) }));
  }
  function append(tool: Tool, parent: number) {
    if (nodes.length >= 20) return;
    select(nodes.length);
    set({ ...project, nodes: [...nodes, { parent, step: step(tool) }] });
  }
  function remove() {
    const next = nodes
      .filter((_, i) => i !== active)
      .map((n) => ({
        ...n,
        parent: n.parent === active ? current.parent : n.parent > active ? n.parent - 1 : n.parent,
      }));
    const valid = invalidate(nodes, outputs, active);
    set({
      ...project,
      nodes: next,
      outputs: Object.fromEntries(
        Object.entries(valid).map(([id, v]) => [+id > active ? +id - 1 : +id, v]),
      ),
    });
    select(0);
  }
  const pending = nodes.map((_, i) => i).filter((i) => !outputs[i]);
  const paid = (ids: number[]) => ids.filter((i) => instructions[nodes[i].step.tool]).length;
  const cost = lookupImagePriceUsd(settings.effectiveModel);
  const estimate = (ids: number[]) =>
    paid(ids) +
    ' AI · ' +
    (paid(ids) && cost === undefined
      ? l('Unpriced', '價格未知')
      : '≈ US$' + ((cost ?? 0) * paid(ids)).toFixed(3));
  const leaves = nodes.flatMap((_, i) =>
    outputs[i] && !nodes.some((n) => n.parent === i) ? [outputs[i]] : [],
  );
  async function run(single: boolean) {
    if (!source || task.current) return;
    const work = single ? invalidate(nodes, outputs, active) : { ...outputs };
    const ids = single ? pathTo(nodes, active).filter((i) => !work[i]) : pending;
    if (paid(ids) && (settings.isDemoMode || !settings.effectiveApiKey.trim()))
      return fail(l('Connect a provider in Settings.', '請先在設定連接 AI 服務。'));
    if (!ids.length) return;
    if (
      ids.some(
        (i) => ['brand', 'watermark'].includes(nodes[i].step.tool) && !nodes[i].step.text.trim(),
      )
    )
      return fail(
        l(
          'Enter the signature for each watermark and brand step.',
          '請填寫浮水印及品牌步驟的文字。',
        ),
      );
    const ctrl = new AbortController();
    task.current = ctrl;
    setBusy(true);
    fail(null);
    const job = trackControlledTask('batch.title', ids.length, ctrl.signal, () => ctrl.abort());
    const service = settings.toServiceSettings(ctrl.signal);
    let count = 0;
    try {
      const errors = await execute(
        nodes,
        work,
        ids,
        async (i, prev) => {
          const data = await runWorkflow(prev ?? source, [nodes[i].step], service, reference);
          ctrl.signal.throwIfAborted();
          if (!settings.isDemoMode && !nodes.some((n) => n.parent === i)) {
            void addToHistory(
              'flows',
              data,
              buildHistoryOptions(
                'flows',
                paid(pathTo(nodes, i)) ? service : { provider: 'local', model: 'Canvas' },
                { nodes, batchIndex: i },
              ),
              source,
              reference ? [{ role: 'person', blob: reference, name: reference.name }] : undefined,
            ).catch(() => fail(t('result.action_failed')));
          }
          return dataURLtoFile(data, 'output-' + (i + 1) + '.' + data.split(';')[0].split('/')[1]);
        },
        () => {
          job.update(++count);
          set({ ...project, outputs: { ...work } });
        },
        ctrl.signal,
      );
      if (errors.size)
        fail(l('Failed steps: ', '失敗步驟：') + [...errors.keys()].map((i) => i + 1).join(', '));
    } catch {
      if (!ctrl.signal.aborted) fail(t('result.action_failed'));
    } finally {
      job.finish(count);
      task.current = null;
      setBusy(false);
    }
  }
  const target = pathTo(nodes, active).filter((i) => !outputs[i] || i === active);
  return (
    <section className="workshop">
      <header>
        <div>
          <h1>{t('history.type.flows')}</h1>
          <p>
            {l(
              'Drop an operation on an input to branch. Completed steps are reused.',
              '拖曳操作到輸入節點建立分支，已完成的步驟會重用。',
            )}
          </p>
        </div>
        <Link to="/workshop">{t('history.type.workshop')} ↗</Link>
      </header>
      <fieldset disabled={!ready || busy}>
        <div className="ws-row">
          <label className="ws-upload">
            {l('Select image', '選擇圖片')}
            <input
              className="sr-only"
              type="file"
              accept="image/*"
              onChange={(e) =>
                input.add(Array.from(e.target.files || []), ([f]) => replace(nodes, f))
              }
            />
          </label>
          <button onClick={() => replace(template())}>{l('Social pack', '社群套圖')}</button>
          <button onClick={() => replace(template(true))}>{l('Product pack', '商品套圖')}</button>
          <button
            onClick={() =>
              triggerBlobDownload(
                new Blob([JSON.stringify({ version: 1, nodes })], { type: 'application/json' }),
                'workflow.json',
              )
            }
          >
            {l('Share JSON (includes text)', '分享 JSON（含文字）')}
          </button>
          <label className="ws-upload">
            {l('Import JSON', '匯入 JSON')}
            <input
              type="file"
              className="sr-only"
              accept=".json"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                try {
                  if (f.size > 100000) throw Error();
                  const data = JSON.parse(await f.text());
                  if (data.version !== 1) throw Error();
                  replace(parseGraph(data.nodes));
                } catch {
                  fail(t('result.action_failed'));
                }
              }}
            />
          </label>
          <button
            onClick={() => {
              set({ nodes: template(), outputs: {} });
              select(0);
              void persistCheckpoint('flows', null);
            }}
          >
            {l('Clear project', '清除專案')}
          </button>
        </div>
        <div className="flow-grid">
          <div>
            <details open={expanded} onToggle={(e) => toggle(e.currentTarget.open)}>
              <summary>{l('Add operation', '新增操作')}</summary>
              <div className="ws-row">
                {Object.entries(tools).map(([k, n]) => (
                  <button
                    key={k}
                    disabled={nodes.length >= 20}
                    draggable
                    onDragStart={(e) => e.dataTransfer.setData('application/x-bloom', k)}
                    onClick={() => append(k as Tool, active)}
                  >
                    + {n[+zh]}
                  </button>
                ))}
              </div>
            </details>
            <div className="flow-tree">
              {[-1, ...nodes.map((_, i) => i)].map((i) => {
                const file = i === -1 ? source : outputs[i];
                return (
                  <button
                    key={i}
                    aria-pressed={i === active}
                    style={{ marginInlineStart: Math.min(pathTo(nodes, i).length, 5) * 12 }}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const k = e.dataTransfer.getData('application/x-bloom');
                      if (!busy && Object.hasOwn(tools, k)) append(k as Tool, i);
                    }}
                    onClick={() => (i === -1 ? append('color', -1) : select(i))}
                  >
                    {file && <Photo file={file} />}
                    <span>
                      {i === -1
                        ? l('Source · add branch', '原圖 · 新增分支')
                        : nodes[i].parent +
                          1 +
                          ' → ' +
                          (i + 1) +
                          ' · ' +
                          tools[nodes[i].step.tool][+zh]}{' '}
                      {file ? '✓' : ''}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
          <div className="ws-options">
            <label>
              {l('Input for step ', '步驟輸入 ')}
              {active + 1}
              <select
                value={current.parent}
                onChange={(e) => edit({ ...current, parent: +e.target.value })}
              >
                {Array.from({ length: active + 1 }, (_, i) => (
                  <option key={i} value={i - 1}>
                    {i === 0 ? l('Source', '原圖') : i + ' · ' + tools[nodes[i - 1].step.tool][+zh]}
                  </option>
                ))}
              </select>
            </label>
            <StepPanel
              value={current.step}
              update={(s) => edit({ ...current, step: s })}
              zh={zh}
              reference={reference}
              choose={(file) => set((prev) => ({ ...prev, reference: file, outputs: {} }))}
            />
            {outputs[active] && (
              <div className="flow-preview">
                <Photo file={outputs[active]} />
                <button onClick={() => triggerBlobDownload(outputs[active], outputs[active].name)}>
                  {l('Download step', '下載此步驟')}
                </button>
              </div>
            )}
            <button onClick={() => remove()} disabled={nodes.length < 2}>
              {l('Delete step', '刪除步驟')}
            </button>
            <button onClick={() => void run(true)} disabled={!source || input.validating}>
              {l('Run to step / redo', '執行至此步驟／重做')} · {estimate(target)}
            </button>
          </div>
        </div>
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <div className="ws-run">
        <span>
          {pending.length} {l('remaining', '待處理')} · {estimate(pending)}
        </span>
        {busy ? (
          <button onClick={() => task.current?.abort()}>{l('Cancel', '取消')}</button>
        ) : (
          <button
            className="ws-primary"
            disabled={!source || !pending.length || input.validating}
            onClick={() => void run(false)}
          >
            {l('Run remaining', '繼續執行')}
          </button>
        )}
        {!!leaves.length && (
          <button
            onClick={() =>
              void downloadBatchWithZipFallback({
                sources: leaves,
                itemFileName: (i) => leaves[i].name,
                zipFileName: 'outputs.zip',
              })
            }
          >
            {l('Download outputs', '下載套圖')} ZIP
          </button>
        )}
      </div>
    </section>
  );
}
