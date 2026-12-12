import React, { useState } from 'react';
import { defaults, parseCube, type ColorValues } from './color';
import { fonts, toLayerMask, toSelection, type Layer, type Project } from './document';
import { adjustMask, invert, type MaskAction, type Tool } from './masks';
import { useSettings } from '../../contexts/SettingsContext';

type Patch = (change: Partial<Layer>, group?: string) => void;
type Label = (en: string, zh: string) => string;
type Fields = { l: Layer; patch: Patch; label: Label };
type SliderProps = {
  label: string;
  value: number;
  min?: number;
  max?: number;
  change: (n: number) => void;
};
export function Slider({ label, value, min = 0, max = 100, change }: SliderProps) {
  return (
    <label className="layer-range">
      <span>{label}</span>
      <output>{Math.round(value)}</output>
      <input
        aria-label={label}
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => change(e.target.valueAsNumber)}
      />
    </label>
  );
}
function TextFields({ l, patch, label: t }: Fields) {
  return (
    <>
      <label>
        {t('Text', '文字')}
        <textarea
          rows={2}
          maxLength={500}
          value={l.text}
          onChange={(e) => patch({ text: e.target.value }, 'text')}
        />
      </label>
      <div className="layer-row">
        <label>
          {t('Font', '字型')}
          <select value={l.font} onChange={(e) => patch({ font: e.target.value })}>
            {fonts.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
        <button aria-pressed={l.bold} onClick={() => patch({ bold: !l.bold })}>
          {t('Bold', '粗體')}
        </button>
      </div>
      <div className="layer-pair">
        <label>
          {t('Fill', '填色')}
          <input
            type="color"
            value={l.fill}
            onChange={(e) => patch({ fill: e.target.value }, 'fill')}
          />
        </label>
        <label>
          {t('Stroke color', '描邊顏色')}
          <input
            type="color"
            value={l.outline}
            onChange={(e) => patch({ outline: e.target.value }, 'outline')}
          />
        </label>
      </div>
      <Slider
        label={t('Stroke', '描邊')}
        value={l.stroke}
        max={25}
        change={(stroke) => patch({ stroke }, 'stroke')}
      />
      <Slider
        label={t('Shadow', '陰影')}
        value={l.shadow}
        max={50}
        change={(shadow) => patch({ shadow }, 'shadow')}
      />
    </>
  );
}
export function Transform({ l, patch, label: t, p }: Fields & { p: Project }) {
  return (
    <>
      <label>
        {t('Layer name', '圖層名稱')}
        <input
          value={l.name}
          maxLength={120}
          onChange={(e) => patch({ name: e.target.value }, 'name')}
        />
      </label>
      {!l.image && <TextFields l={l} patch={patch} label={t} />}
      <div className="layer-pair">
        {(['x', 'y', 'w', 'h'] as const).map((key, i) => {
          const min = i < 2 ? -32768 : 1,
            max = i < 2 ? 32768 : 16384;
          return (
            <label key={key}>
              {
                [
                  t('Center X', '中心 X'),
                  t('Center Y', '中心 Y'),
                  t('Width', '寬度'),
                  t('Height', '高度'),
                ][i]
              }
              <input
                type="number"
                onFocus={(e) => e.target.select()}
                min={min}
                max={max}
                value={Math.round(l[key])}
                onChange={(e) => {
                  const v = e.target.valueAsNumber;
                  if (Number.isFinite(v) && v >= min && v <= max) patch({ [key]: v }, key);
                }}
              />
            </label>
          );
        })}
      </div>
      <Slider
        label={t('Rotation', '旋轉')}
        min={-180}
        max={180}
        value={l.angle}
        change={(angle) => patch({ angle }, 'angle')}
      />
      <Slider
        label={t('Skew', '斜切')}
        min={-70}
        max={70}
        value={l.skew}
        change={(skew) => patch({ skew }, 'skew')}
      />
      <div className="layer-pair">
        <button aria-pressed={l.flipX} onClick={() => patch({ flipX: !l.flipX })}>
          {t('Flip X', '水平翻轉')}
        </button>
        <button aria-pressed={l.flipY} onClick={() => patch({ flipY: !l.flipY })}>
          {t('Flip Y', '垂直翻轉')}
        </button>
        <button onClick={() => patch({ x: p.width / 2, y: p.height / 2 })}>
          {t('Center', '置中')}
        </button>
        <button
          onClick={() => {
            const w = l.image?.width ?? l.w,
              h = l.image?.height ?? l.h,
              k = Math.min(p.width / w, p.height / h);
            patch({
              x: p.width / 2,
              y: p.height / 2,
              w: Math.max(1, Math.round(w * k)),
              h: Math.max(1, Math.round(h * k)),
              angle: 0,
              skew: 0,
            });
          }}
        >
          {t('Fit canvas', '符合畫布')}
        </button>
      </div>
    </>
  );
}

export function Color({ l, patch, label: t }: Fields) {
  const c = l.color;
  const [error, setError] = useState(false);
  function control(key: keyof ColorValues, title: string, min = 0, max = 255) {
    return (
      <Slider
        label={title}
        value={c[key]}
        min={min}
        max={max}
        change={(v) => patch({ color: { ...c, [key]: v } }, key)}
      />
    );
  }
  return (
    <>
      <details open>
        <summary>{t('Tone curve', '色調曲線')}</summary>
        <svg viewBox="0 0 255 255" aria-hidden="true" className="layer-curve">
          <path
            d="M0 255L255 0M64 0V255M128 0V255M192 0V255M0 64H255M0 128H255M0 192H255"
            stroke="currentColor"
            opacity=".2"
            fill="none"
          />
          <polyline
            points={
              '0,255 64,' +
              (255 - c.shadows) +
              ' 128,' +
              (255 - c.midtones) +
              ' 192,' +
              (255 - c.highlights) +
              ' 255,0'
            }
            stroke="currentColor"
            strokeWidth={4}
            fill="none"
          />
        </svg>
        {control('shadows', t('Shadows', '暗部'))}
        {control('midtones', t('Midtones', '中間調'))}
        {control('highlights', t('Highlights', '亮部'))}
      </details>
      <details>
        <summary>{t('Levels', '色階')}</summary>
        {control('black', t('Black point', '黑點'), 0, c.white - 1)}
        {control('white', t('White point', '白點'), c.black + 1)}
        {control('gamma', t('Gamma × 100', '伽瑪 × 100'), 10, 300)}
      </details>
      <details>
        <summary>{t('HSL & white balance', 'HSL 與白平衡')}</summary>
        {control('hue', t('Hue', '色相'), -180, 180)}
        {control('saturation', t('Saturation', '飽和度'), -100, 100)}
        {control('lightness', t('Lightness', '亮度'), -100, 100)}
        {control('warmth', t('Temperature', '色溫'), -100, 100)}
        {control('tint', t('Tint', '色偏'), -100, 100)}
      </details>
      <label className="layer-file">
        {t('Import LUT (.cube)', '匯入 LUT (.cube)')}
        <input
          type="file"
          accept=".cube"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            try {
              if (file.size > 12_000_000) throw Error();
              patch({ lut: parseCube(await file.text(), file.name.slice(0, 120)) });
              setError(false);
            } catch {
              setError(true);
            }
          }}
        />
      </label>
      {error && (
        <p role="alert">
          {t('Use a 3D .cube file, size 2–65.', '請使用尺寸 2–65 的 3D .cube 檔案。')}
        </p>
      )}
      {l.lut && (
        <>
          <p>{l.lut.name}</p>
          {control('mix', t('LUT intensity', 'LUT 強度'), 0, 100)}
          <button onClick={() => patch({ lut: undefined })}>{t('Remove LUT', '移除 LUT')}</button>
        </>
      )}
      <button onClick={() => patch({ color: { ...defaults }, lut: undefined })}>
        {t('Reset color', '重設顏色')}
      </button>
    </>
  );
}
type SelectionProps = {
  p: Project;
  commit: (p: Project) => void;
  tool: Tool;
  choose: (tool: Tool) => void;
  add: boolean;
  setAdd: (b: boolean) => void;
  brush: number;
  setBrush: (n: number) => void;
};
export function Selection({
  l,
  patch,
  label: t,
  p,
  commit,
  tool,
  choose,
  add,
  setAdd,
  brush,
  setBrush,
}: Fields & SelectionProps) {
  const [radius, setRadius] = useState(6);
  function modify(op: MaskAction) {
    if (p.selection) commit({ ...p, selection: adjustMask(p.selection, radius, op) });
    else if (l.mask) patch({ mask: adjustMask(l.mask, radius, op) });
  }
  function apply(hide: boolean) {
    if (!p.selection) return;
    const mask = toLayerMask(p, l, p.selection, hide);
    commit({
      ...p,
      selection: null,
      layers: p.layers.map((row) => (row.id === l.id ? { ...row, mask } : row)),
    });
    choose('move');
  }
  return (
    <>
      <p>
        {t(
          'Blue marks the selection. Adjustments affect the selection first, otherwise the layer mask.',
          '藍色為選取區。調整先作用於選區，無選區時調整目前圖層遮罩。',
        )}
      </p>
      <label className="layer-row">
        <input type="checkbox" checked={add} onChange={(e) => setAdd(e.target.checked)} />
        {t('Add to selection', '加入選區')}
      </label>
      <Slider
        label={t('Brush diameter', '筆刷直徑')}
        min={1}
        max={400}
        value={brush}
        change={setBrush}
      />
      <button aria-pressed={tool === 'maskErase'} onClick={() => choose('maskErase')}>
        {t('Erase on layer mask', '擦除圖層遮罩')}
      </button>
      <div className="layer-pair">
        <button
          disabled={!p.selection}
          onClick={() => p.selection && commit({ ...p, selection: invert(p.selection) })}
        >
          {t('Invert selection', '反向選取')}
        </button>
        <button disabled={!p.selection} onClick={() => commit({ ...p, selection: null })}>
          {t('Deselect', '取消選取')}
        </button>
      </div>
      <Slider
        label={t('Mask radius', '遮罩半徑')}
        value={radius}
        min={1}
        max={64}
        change={setRadius}
      />
      <div className="layer-row">
        {(['feather', 'grow', 'shrink'] as const).map((action, i) => (
          <button key={action} disabled={!p.selection && !l.mask} onClick={() => modify(action)}>
            {[t('Feather', '羽化'), t('Grow', '擴張'), t('Shrink', '縮小')][i]}
          </button>
        ))}
      </div>
      <div className="layer-pair">
        <button disabled={!p.selection} onClick={() => apply(false)}>
          {t('Reveal selection', '顯示選區')}
        </button>
        <button disabled={!p.selection} onClick={() => apply(true)}>
          {t('Hide selection', '隱藏選區')}
        </button>
        <button disabled={!l.mask} onClick={() => commit({ ...p, selection: toSelection(p, l) })}>
          {t('Load mask', '載入遮罩')}
        </button>
        <button disabled={!l.mask} onClick={() => patch({ mask: null })}>
          {t('Clear mask', '清除遮罩')}
        </button>
      </div>
    </>
  );
}

export function AI({
  label: t,
  p,
  l,
  run,
  cut,
}: {
  label: Label;
  p: Project;
  l: Layer;
  run: (prompt: string) => void;
  cut: (strength: number) => void;
}) {
  const settings = useSettings();
  const [prompt, setPrompt] = useState('');
  const [strength, setStrength] = useState(60);
  return (
    <>
      <strong>{t('Local portrait cutout', '本機人像去背')}</strong>
      <p>
        {t(
          'Uses the selected image layer. First use downloads MODNet (~25 MB). Replaces its mask.',
          '使用目前圖片圖層，首次下載 MODNet 約 25 MB，將替換此圖層遮罩。',
        )}
      </p>
      <Slider
        label={t('Hair edge refinement', '髮絲邊緣修復')}
        value={strength}
        change={setStrength}
      />
      <button disabled={!l.image} onClick={() => cut(strength)}>
        {t('Remove background', '移除背景')}
      </button>
      <hr />
      <strong>{t('AI repaint', 'AI 局部重繪')}</strong>
      <p>
        {t(
          'Draw a selection first. Repaint sends the visible composition and selection to your provider and may incur charges. The patch is added as a new layer.',
          '先建立選區。重繪時合成影像及選區將傳送至供應商，可能產生費用。重繪結果會加入新圖層。',
        )}
      </p>
      <label>
        {t('Edit instructions', '編輯指示')}
        <textarea
          rows={3}
          value={prompt}
          maxLength={4000}
          onChange={(e) => setPrompt(e.target.value)}
        />
      </label>
      {settings.isDemoMode || !settings.effectiveApiKey ? (
        <p>{t('Set up a provider and API key to repaint.', '請先設定供應商及 API 金鑰。')}</p>
      ) : null}
      <button
        className="accent"
        disabled={
          !p.selection || !prompt.trim() || settings.isDemoMode || !settings.effectiveApiKey
        }
        onClick={() => run(prompt.trim())}
      >
        {t('Repaint selection', '重繪選區')}
      </button>
    </>
  );
}
