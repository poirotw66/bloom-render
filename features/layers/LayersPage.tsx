import React, { useRef, useState } from 'react';
import { useLanguage } from '../../contexts/LanguageContext';
import { useSettings } from '../../contexts/SettingsContext';
import { useToolImage } from '../../hooks/useToolImage';
import { useGenerationTask } from '../../hooks/useGenerationTask';
import { useUnsavedWork } from '../../hooks/useUnsavedWork';
import { formatApiErrorMessage } from '../../services/gemini/shared';
import {
  blank,
  blends,
  change,
  decodeImage,
  deserialize,
  encode,
  initial,
  layer,
  maxLayers,
  render,
  serialize,
  type Layer,
  type Project,
} from './document';
import { AI, Color, Selection, Slider, Transform } from './Inspector';
import type { Tool } from './masks';
import Stage from './Stage';
import Shortcuts from './Shortcuts';
import './layers.css';

const tools = ['move', 'rectangle', 'lasso', 'brush', 'erase'] as const;
function download(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export default function LayersPage() {
  const { language, t } = useLanguage();
  const zh = language === 'zh-TW';
  const label = (en: string, tw: string) => (zh ? tw : en);
  const settings = useSettings();
  const [start] = useState(() => blank());
  const [state, setState] = useState(() => initial(start));
  const p = state.present;
  const [saved, setSaved] = useState(p);
  const [id, setId] = useState('');
  const l = p.layers.find((item) => item.id === id) ?? p.layers[p.layers.length - 1];
  const [tool, setTool] = useState<Tool>('move');
  const [tab, setTab] = useState(0);
  const [zoom, setZoom] = useState(100);
  const [brush, setBrush] = useState(60);
  const [add, setAdd] = useState(true);
  const [error, setError] = useState('');
  const [format, setFormat] = useState('png');
  const [working, setWorking] = useState(false);
  const [progress, setProgress] = useState(0);
  const [size, setSize] = useState([1080, 1080]);
  const pick = useRef<HTMLInputElement>(null);
  const open = useRef<HTMLInputElement>(null);
  const task = useGenerationTask('history.type.editor');
  const busy = task.loading || working;
  const dirty = p !== saved;
  useUnsavedWork(dirty);
  const limit = label(
    'Use up to 24 layers and 64 million source and mask pixels.',
    '最多 24 個圖層，原圖與遮罩合計上限 6,400 萬像素。',
  );
  const invalid = label(
    'Unable to open this file. Check the format and file size.',
    '無法開啟此檔案，請檢查格式與大小。',
  );
  function commit(next: Project, group?: string) {
    const images = new Set([
      next.selection,
      ...next.layers.flatMap((row) => [row.image, row.mask]),
    ]);
    const count = Array.from(images).reduce((sum, a) => sum + (a ? a.width * a.height : 0), 0);
    if (next.layers.length > maxLayers || count > 64_000_000) {
      setError(limit);
      return;
    }
    setError('');
    setState((prev) => change(prev, next, group));
  }
  function patch(diff: Partial<Layer>, group?: string) {
    if (!l) return;
    commit(
      { ...p, layers: p.layers.map((row) => (row.id === l.id ? { ...row, ...diff } : row)) },
      group ? l.id + group : undefined,
    );
  }
  function choose(next: Tool) {
    setTool(next);
    setTab(next === 'move' ? 0 : 1);
  }
  function append(item: Layer) {
    if (p.layers.length >= maxLayers) {
      setError(limit);
      return;
    }
    commit({ ...p, layers: [...p.layers, item], selection: null });
    choose('move');
    setId(item.id);
  }
  function remove() {
    if (l) commit({ ...p, layers: p.layers.filter((item) => item !== l) });
  }
  function move(offset: number) {
    const layers = [...p.layers];
    const i = layers.indexOf(l);
    layers.splice(i, 1);
    layers.splice(i + offset, 0, l);
    commit({ ...p, layers });
  }
  async function importImages(files: File[]) {
    if (busy || !files.length) return;
    if (files.length + p.layers.length > maxLayers) {
      setError(limit);
      return;
    }
    setWorking(true);
    setError('');
    try {
      const next = { ...p, layers: [...p.layers] };
      let pixels = 0;
      for (const file of files) {
        const image = await decodeImage(file);
        pixels += image.width * image.height;
        if (pixels > 64_000_000) {
          setError(limit);
          return;
        }
        if (!next.layers.length && p === start) {
          next.width = image.width;
          next.height = image.height;
        }
        next.layers.push(layer(file.name.slice(0, 120), image, next.width, next.height));
      }
      commit(next);
      setId(next.layers[next.layers.length - 1].id);
      choose('move');
    } catch {
      setError(invalid);
    } finally {
      setWorking(false);
    }
  }
  useToolImage((file) => void importImages([file]));
  function replace(next: Project) {
    setSaved(next);
    setState(initial(next));
    setId('');
    choose('move');
    setZoom(100);
    setError('');
  }
  const allowReplace = () => !dirty || window.confirm(t('main.unsaved_confirm'));
  async function load(file: File) {
    if (!allowReplace()) return;
    setWorking(true);
    try {
      if (file.size > 180 * 1024 * 1024) throw Error();
      replace(await deserialize(await file.text()));
    } catch {
      setError(invalid);
    } finally {
      setWorking(false);
    }
  }
  function save() {
    try {
      const blob = new Blob([serialize(p)], { type: 'application/json' });
      if (blob.size > 180 * 1024 * 1024) {
        setError(
          label(
            'Project exceeds 180 MiB. Remove large layers before saving.',
            '專案超過 180 MiB，請先移除大型圖層。',
          ),
        );
        return;
      }
      download(blob, 'Bloom.bloom.json');
      setSaved(p);
      setError('');
    } catch {
      setError(t('result.action_failed'));
    }
  }
  async function exportImage() {
    setWorking(true);
    try {
      const blob = await encode(render(p, 4096, format === 'jpeg'), 'image/' + format);
      download(blob, 'Bloom.' + blob.type.split('/')[1]);
      setError('');
    } catch {
      setError(t('result.action_failed'));
    } finally {
      setWorking(false);
    }
  }
  function ai(prompt?: string, strength = 0) {
    if (!l) return;
    if (prompt && p.layers.length >= maxLayers) {
      setError(limit);
      return;
    }
    setError('');
    setProgress(0);
    void task.run(
      async (attempt) => {
        const { cutout, repaint } = await import('./ai');
        if (!attempt.isCurrent()) return;
        if (prompt) {
          const result = await repaint(
            p,
            prompt,
            settings.toServiceSettings(attempt.signal),
            label('AI repaint', 'AI 局部重繪'),
          );
          if (attempt.isCurrent()) append(result);
        } else if (l.image) {
          const mask = await cutout(l.image, strength, (value) => {
            if (attempt.isCurrent()) setProgress(value);
          });
          if (attempt.isCurrent()) patch({ mask });
        }
      },
      (err) =>
        setError(
          err instanceof Error && err.message === 'selection'
            ? t('main.error_no_mask')
            : prompt
              ? formatApiErrorMessage(err, t, 'edit')
              : t('enhance.error_failed'),
        ),
    );
  }
  const undo = () => setState((prev) => change(prev, 'undo'));
  const redo = () => setState((prev) => change(prev, 'redo'));
  const props = { l, patch, label };
  const tabs = zh ? ['圖層', '遮罩', '調色', '智慧工具'] : ['Layer', 'Mask', 'Color', 'AI'];
  const toolLabels = zh
    ? ['移動', '矩形', '套索', '筆刷', '橡皮擦']
    : ['Move', 'Rectangle', 'Lasso', 'Brush', 'Eraser'];
  return (
    <section className="layer-editor">
      <header>
        <div>
          <h1>{label('Layer editor', '圖層編輯器')}</h1>
          <p>
            {p.width} × {p.height} px · {p.layers.length} {label('layers', '個圖層')}{' '}
            {dirty && label('· Unsaved', '· 尚未儲存')}
          </p>
        </div>
        <div className="layer-row">
          <button disabled={busy} onClick={() => open.current?.click()}>
            {label('Open project', '開啟專案')}
          </button>
          <input
            type="file"
            hidden
            ref={open}
            accept=".json,application/json"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void load(file);
            }}
          />
          <button disabled={busy} onClick={save}>
            {label('Save project', '儲存專案')}
          </button>
          <select
            aria-label={label('Export format', '匯出格式')}
            value={format}
            onChange={(e) => setFormat(e.target.value)}
          >
            {['png', 'jpeg', 'webp'].map((f) => (
              <option key={f} value={f}>
                {f.toUpperCase()}
              </option>
            ))}
          </select>
          <button className="accent" disabled={busy || !l} onClick={() => void exportImage()}>
            {label('Export image', '匯出圖片')}
          </button>
        </div>
      </header>
      {error && <p role="alert">{error}</p>}
      {busy && (
        <div className="layer-row">
          <span role="status">
            {t('main.loading')} {progress > 0 && Math.round(progress) + '%'}
          </span>
          {task.loading && <button onClick={task.cancel}>{t('generation.cancel')}</button>}
        </div>
      )}
      <fieldset disabled={busy} className="layer-layout">
        <aside className="layer-stack">
          <div className="layer-pair">
            <button className="accent" onClick={() => pick.current?.click()}>
              {label('Add image', '新增圖片')}
            </button>
            <input
              hidden
              type="file"
              multiple
              accept="image/png,image/jpeg,image/webp,image/avif"
              ref={pick}
              onChange={(e) => {
                const files = Array.from(e.target.files ?? []);
                e.target.value = '';
                void importImages(files);
              }}
            />
            <button onClick={() => append(layer(label('Text', '文字'), null, p.width, p.height))}>
              {label('Add text', '新增文字')}
            </button>
          </div>
          <h2>{label('Layers', '圖層')}</h2>
          <ol>
            {[...p.layers].reverse().map((row) => (
              <li key={row.id}>
                <button
                  aria-label={
                    (row.visible ? label('Hide ', '隱藏 ') : label('Show ', '顯示 ')) + row.name
                  }
                  onClick={() =>
                    commit({
                      ...p,
                      layers: p.layers.map((x) => (x === row ? { ...x, visible: !x.visible } : x)),
                    })
                  }
                >
                  {row.visible ? '◉' : '○'}
                </button>
                <button
                  aria-pressed={l === row}
                  onClick={() => {
                    setId(row.id);
                    choose('move');
                  }}
                >
                  {row.image ? '▧' : 'T'} · {row.name} {row.mask && '◐'}
                </button>
              </li>
            ))}
          </ol>
          {l && (
            <>
              <div className="layer-pair">
                <button disabled={l === p.layers[p.layers.length - 1]} onClick={() => move(1)}>
                  {label('Move up', '上移')}
                </button>
                <button disabled={l === p.layers[0]} onClick={() => move(-1)}>
                  {label('Move down', '下移')}
                </button>
                <button
                  onClick={() =>
                    append({ ...l, name: (l.name + ' 2').slice(0, 120), id: crypto.randomUUID() })
                  }
                >
                  {label('Duplicate', '複製')}
                </button>
                <button onClick={remove}>{label('Delete', '刪除')}</button>
              </div>
              <Slider
                label={label('Opacity', '透明度')}
                value={l.opacity}
                change={(opacity) => patch({ opacity }, 'opacity')}
              />
              <label>
                {label('Blend mode', '混合模式')}
                <select
                  value={l.blend}
                  onChange={(e) => patch({ blend: e.target.value as Layer['blend'] })}
                >
                  {blends.map((blend, i) => (
                    <option value={blend} key={blend}>
                      {zh
                        ? [
                            '正常',
                            '色彩增值',
                            '濾色',
                            '覆蓋',
                            '變暗',
                            '變亮',
                            '柔光',
                            '實光',
                            '差異',
                            '顏色',
                            '明度',
                          ][i]
                        : i
                          ? blend
                          : 'Normal'}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
          <details>
            <summary>{label('New canvas', '新增畫布')}</summary>
            <div className="layer-pair">
              {size.map((n, i) => (
                <label key={i}>
                  {i ? label('Height (px)', '高度 (px)') : label('Width (px)', '寬度 (px)')}
                  <input
                    type="number"
                    min={1}
                    max={4096}
                    value={n || ''}
                    onChange={(e) =>
                      setSize(size.map((v, j) => (j === i ? Number(e.target.value) : v)))
                    }
                  />
                </label>
              ))}
            </div>
            <button
              disabled={!size.every((n) => Number.isInteger(n) && n > 0 && n <= 4096)}
              onClick={() => {
                if (allowReplace()) replace(blank(size[0], size[1]));
              }}
            >
              {label('Create blank canvas', '建立空白畫布')}
            </button>
          </details>
          {!busy && (
            <Shortcuts
              zh={zh}
              actions={{
                undo,
                redo,
                save,
                move: () => choose('move'),
                rectangle: () => choose('rectangle'),
                lasso: () => choose('lasso'),
                brush: () => choose('brush'),
                erase: () => choose('erase'),
                deselect: () => {
                  if (p.selection) commit({ ...p, selection: null });
                },
                delete: remove,
              }}
            />
          )}
        </aside>
        <div className="layer-center">
          <div className="layer-row">
            <button aria-label={label('Undo', '復原')} disabled={!state.past.length} onClick={undo}>
              ↶
            </button>
            <button
              aria-label={label('Redo', '重做')}
              disabled={!state.future.length}
              onClick={redo}
            >
              ↷
            </button>
            {tools.map((mode, i) => (
              <button
                key={mode}
                disabled={!l}
                aria-pressed={tool === mode}
                onClick={() => choose(mode)}
              >
                {toolLabels[i]}
              </button>
            ))}
          </div>
          <div
            className="layer-stage"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              void importImages(Array.from(e.dataTransfer.files));
            }}
          >
            <Stage
              project={p}
              active={l}
              tool={tool}
              brush={brush}
              add={add}
              zoom={zoom}
              disabled={busy}
              zh={zh}
              commit={commit}
            />
            {!l && (
              <button className="layer-start" onClick={() => pick.current?.click()}>
                {label('Drop images here or choose files', '拖入圖片或選擇檔案')}
              </button>
            )}
          </div>
          <div className="layer-row">
            <p>
              {!l
                ? label(
                    'The first image sets canvas size up to 4096 px.',
                    '首張圖片決定畫布大小，上限 4096 px。',
                  )
                : tool === 'move'
                  ? label(
                      'Drag to move. Drag corners to resize. Hold Shift for proportions.',
                      '拖曳移動，拖曳角落變形。按住 Shift 維持比例。',
                    )
                  : label(
                      'Draw on the canvas. Blue marks the selected area.',
                      '在畫布上繪製，藍色表示選取範圍。',
                    )}
            </p>
            <select
              aria-label={label('Canvas zoom', '畫布縮放')}
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
            >
              {[50, 75, 100, 150, 200, 300].map((z) => (
                <option key={z} value={z}>
                  {z === 100 ? label('Fit', '符合視窗') : z + '%'}
                </option>
              ))}
            </select>
          </div>
        </div>
        <aside className="layer-inspector">
          <div className="layer-tabs">
            {tabs.map((text, i) => (
              <button
                key={text}
                aria-pressed={i === tab}
                onClick={() => {
                  setTab(i);
                  if (i !== 1) setTool('move');
                }}
              >
                {text}
              </button>
            ))}
          </div>
          {!l ? (
            <p>
              {label(
                'Add an image or a text layer to begin. Save a project to keep layers editable.',
                '新增圖片或文字圖層開始。儲存專案可保留可編輯圖層。',
              )}
            </p>
          ) : (
            <>
              {tab === 0 && <Transform {...props} p={p} />}
              {tab === 1 && (
                <Selection
                  {...props}
                  p={p}
                  commit={commit}
                  tool={tool}
                  choose={choose}
                  add={add}
                  setAdd={setAdd}
                  brush={brush}
                  setBrush={setBrush}
                />
              )}
              {tab === 2 && <Color {...props} />}
              {tab === 3 && (
                <AI
                  {...props}
                  p={p}
                  cut={(strength) => ai(undefined, strength)}
                  run={(prompt) => ai(prompt)}
                />
              )}
            </>
          )}
        </aside>
      </fieldset>
    </section>
  );
}
