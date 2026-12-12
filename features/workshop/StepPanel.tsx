import React, { lazy, Suspense } from 'react';
import { filters, formats, tools, step, instructions, type Step, type Tool } from './workflow';
const Profiles = lazy(() => import('../../components/CharacterProfiles'));

export default function StepPanel({
  value: s,
  update,
  zh,
  reference,
  choose,
}: {
  value: Step;
  update: (s: Step) => void;
  zh: boolean;
  reference?: File;
  choose: (file?: File) => void;
}) {
  const label = (en: string, tw: string) => (zh ? tw : en);
  const set = (patch: Partial<Step>) => update({ ...s, ...patch });
  const range = (key: keyof Step, name: string, min = 0, max = 100) => (
    <label>
      {name} · {s[key]}%
      <input
        type="range"
        min={min}
        max={max}
        value={s[key]}
        onChange={(e) => set({ [key]: +e.target.value })}
      />
    </label>
  );
  const mark = s.tool === 'brand' || s.tool === 'watermark';
  return (
    <>
      <label>
        {label('Operation', '操作')}
        <select value={s.tool} onChange={(e) => update(step(e.target.value as Tool))}>
          {Object.entries(tools).map(([k, names]) => (
            <option key={k} value={k}>
              {names[+zh]} {instructions[k as Tool] ? '· AI' : ''}
            </option>
          ))}
        </select>
      </label>
      {['brand', 'crop', 'resize'].includes(s.tool) && (
        <label>
          {label('Output size', '輸出尺寸')}
          <select
            value={s.format}
            onChange={(e) => set({ format: e.target.value as Step['format'] })}
          >
            {Object.keys(formats).map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
      )}
      {s.tool === 'crop' && (
        <p>
          {label(
            'Fills the frame around areas with strong edges.',
            '依影像邊緣密度選擇構圖，裁滿畫面。',
          )}
        </p>
      )}
      {s.tool === 'color' && (
        <>
          <label>
            {label('Filter', '濾鏡')}
            <select
              value={s.filter}
              onChange={(e) => set({ filter: e.target.value as Step['filter'] })}
            >
              {Object.keys(filters).map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          {range('brightness', label('Brightness', '亮度'), 10, 200)}
          {range('contrast', label('Contrast', '對比'), 10, 200)}
          {range('saturation', label('Saturation', '飽和度'), 0, 200)}
        </>
      )}
      {mark && (
        <>
          <label>
            {label('Signature', '品牌文字')}
            <input
              type="text"
              maxLength={80}
              value={s.text}
              onChange={(e) => set({ text: e.target.value })}
            />
          </label>
          <label>
            {label('Alignment', '對齊')}
            <select value={s.position} onChange={(e) => set({ position: e.target.value })}>
              {['left', 'center', 'right'].map((k, i) => (
                <option key={k} value={k}>
                  {zh ? ['靠左', '置中', '靠右'][i] : k}
                </option>
              ))}
            </select>
          </label>
          {range('opacity', label('Opacity', '不透明度'), 1)}
        </>
      )}
      {(mark || s.tool === 'resize') && (
        <label>
          {mark ? label('Text colour', '文字顏色') : label('Background', '背景色')}
          <input type="color" value={s.color} onChange={(e) => set({ color: e.target.value })} />
        </label>
      )}
      {s.tool === 'brand' && (
        <label>
          {label('Brand colour', '品牌色')}
          <input type="color" value={s.accent} onChange={(e) => set({ accent: e.target.value })} />
        </label>
      )}
      {instructions[s.tool] && (
        <>
          <label>
            {label('Art direction', '風格與細節')}
            <textarea
              value={s.text}
              maxLength={1000}
              rows={3}
              onChange={(e) => set({ text: e.target.value })}
            />
          </label>
          {s.tool === 'model' && (
            <Suspense fallback={<progress />}>
              <Profiles
                onUse={(file, description) => {
                  choose(file);
                  set({ text: description.slice(0, 1000) });
                }}
              />
              {reference && <button onClick={() => choose()}>{reference.name} ×</button>}
            </Suspense>
          )}
          {s.tool === 'extend' && range('padding', label('Border per side', '每側擴展'), 5, 50)}
          {s.tool === 'remove' && (
            <>
              <p>
                {label(
                  'Coordinates refer to the input of this step. Models without masks use a pink overlay and coordinates.',
                  '範圍依此步驟輸入圖計算。不支援遮罩的模型使用粉色標記與文字座標。',
                )}
              </p>
              {range('x', label('Left', '左'), 0, 100 - s.width)}
              {range('y', label('Top', '上'), 0, 100 - s.height)}
              {range('width', label('Width', '寬'), 1, 100 - s.x)}
              {range('height', label('Height', '高'), 1, 100 - s.y)}
            </>
          )}
        </>
      )}
    </>
  );
}
