import { useState, useEffect } from 'react';
import { useLanguage } from '../../contexts/LanguageContext';
import { useSettings } from '../../contexts/SettingsContext';
import CompareSlider from '../../components/CompareSlider';
import ContinueWithImage from '../../components/ContinueWithImage';
import { downloadBatchWithZipFallback } from '../../utils/downloadHelpers';
import { UI_CARD, UI_BTN_SECONDARY } from '../../utils/uiClasses';
import { score, benchmarkReport, type Output } from './series';

function usePreview(file?: File) {
  const [src, set] = useState('');
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    set(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return file ? src : '';
}
export function Preview({ file }: { file: File }) {
  const src = usePreview(file);
  return src ? <img className="h-24 w-full object-contain" src={src} alt={file.name} /> : null;
}
interface Actions {
  busy: boolean;
  review: (row: Output) => void;
  remove: (row: Output) => void;
}
function Card({ row, best, busy, review, remove }: Actions & { row: Output; best: boolean }) {
  const zh = useLanguage().language === 'zh-TW';
  const l = (en: string, tw: string) => (zh ? tw : en);
  const settings = useSettings();
  const [against, setAgainst] = useState(-1);
  const src = usePreview(row.file);
  const views = [...row.references.map((r) => r.file), ...(row.garment ? [row.garment] : [])];
  const before = usePreview(views[against]);
  const { metrics, audit } = row;
  const warnings = [
    metrics.exposure < 70 ? l('Check highlights and shadows', '檢查亮暗部細節') : '',
    metrics.detail < 45 ? l('Little edge detail', '細節偏少') : '',
    metrics.composition < 65 ? l('Inspect crop and balance', '檢查裁切與視覺平衡') : '',
  ].filter(Boolean);
  return (
    <article className={UI_CARD + ' p-4 min-w-0 text-sm space-y-3'}>
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-semibold break-words min-w-0">
          {row.label}
          {best && <span className="block brand-text-strong">{l('Recommended', '推薦')}</span>}
        </h3>
        <strong className="tabular-nums text-xl">{score(row)}/100</strong>
      </div>
      {src &&
        (before ? (
          <CompareSlider
            originalUrl={before}
            currentUrl={src}
            imageClassName="max-h-96 object-contain w-full"
          />
        ) : (
          <img src={src} alt={row.label} className="h-72 object-contain w-full" />
        ))}
      {views.length > 0 && (
        <div className="flex gap-2 flex-wrap">
          {views.map((file, i) => (
            <button
              className={UI_BTN_SECONDARY}
              type="button"
              key={i}
              aria-pressed={i === against}
              onClick={() => setAgainst(i === against ? -1 : i)}
            >
              {i === against
                ? l('Hide slider', '關閉比較')
                : file === row.garment
                  ? l('Compare garment', '比較服裝')
                  : l('View ', '角度 ') + (i + 1)}
            </button>
          ))}
        </div>
      )}
      {row.model && (
        <p className="theme-ink-muted break-words">
          {row.model} · {((row.ms ?? 0) / 1000).toFixed(1)}s ·{' '}
          {row.cost === undefined
            ? l('Cost unknown', '價格未知')
            : (row.reported ? l('Reported ', '回報 ') : '≈ ') + '$' + row.cost.toFixed(4)}
        </p>
      )}
      {[
        [l('Exposure', '曝光'), metrics.exposure],
        [l('Detail', '細節'), metrics.detail],
        [l('Composition', '構圖'), metrics.composition],
        [l('Reference color & texture', '參考圖色彩與紋理'), row.match],
        [l('Garment color & texture', '服裝色彩與紋理'), row.garmentMatch],
      ].map(
        ([label, value]) =>
          value !== undefined && (
            <div key={label} className="flex gap-2 items-center justify-between">
              <span>{label}</span>
              <meter
                className="flex-1 max-w-36"
                min={0}
                max={100}
                value={Number(value)}
                aria-label={String(label)}
              />
              <span>{value}</span>
            </div>
          ),
      )}
      {warnings.length > 0 && <p>{warnings.join(' · ')}</p>}
      {audit ? (
        <div className="space-y-1 border-t theme-border pt-2">
          <strong>Gemini · {audit.score}/100</strong>
          {(
            [
              ['face', l('Face', '臉部')],
              ['hands', l('Hands', '手部')],
              ['composition', l('Framing', '取景')],
              ['consistency', l('Continuity', '人物與外觀一致性')],
              ['preservation', l('Pattern fidelity', '服裝圖案保留')],
            ] as const
          ).map(([key, label]) => (
            <p key={key}>
              <strong>{label}</strong> · {audit[key]}
            </p>
          ))}
        </div>
      ) : (
        <p className="theme-ink-muted">
          {l('Face, hands and continuity have not been reviewed.', '臉部、手部及一致性尚未檢查。')}
        </p>
      )}
      {settings.imageProvider === 'gemini' && settings.effectiveApiKey.trim() && (
        <button
          type="button"
          disabled={busy}
          className={UI_BTN_SECONDARY}
          onClick={() => review(row)}
        >
          {l('Send image & references to Gemini for review', '將作品及參考圖送至 Gemini 檢查')}
        </button>
      )}
      <div className="flex flex-wrap gap-2">
        {src && (
          <a download={row.file.name} href={src} className={UI_BTN_SECONDARY}>
            {l('Download', '下載')}
          </a>
        )}
        <button
          type="button"
          className={UI_BTN_SECONDARY}
          disabled={busy}
          onClick={() => remove(row)}
        >
          {l('Remove', '移除')}
        </button>
      </div>
      <ContinueWithImage image={row.file} />
    </article>
  );
}
export default function ComparisonWall({
  rows,
  clear,
  ...actions
}: Actions & { rows: Output[]; clear: () => void }) {
  const zh = useLanguage().language === 'zh-TW';
  const [ranked, rank] = useState(true);
  const [error, fail] = useState(false);
  if (!rows.length) return null;
  const order = [...rows].sort((a, b) => score(b) - score(a));
  const report = () => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify(benchmarkReport(rows), null, 2)], { type: 'application/json' }),
    );
    link.download = 'benchmark.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap gap-3 items-center">
        <h2 className="font-semibold text-xl">
          {zh ? '並排比較' : 'Comparison wall'} · {rows.length}
        </h2>
        <label className="text-sm">
          <input type="checkbox" checked={ranked} onChange={(e) => rank(e.target.checked)} />{' '}
          {zh ? '依分數排序' : 'Rank by score'}
        </label>
        <button type="button" className={UI_BTN_SECONDARY} onClick={report}>
          {zh ? '匯出基準報告' : 'Export benchmarks'}
        </button>
        <button
          type="button"
          className={UI_BTN_SECONDARY}
          onClick={() =>
            void downloadBatchWithZipFallback({
              sources: rows.map((row) => row.file),
              itemFileName: (i) => i + 1 + '-' + rows[i].file.name,
              zipFileName: 'series.zip',
            }).catch(() => fail(true))
          }
        >
          {zh ? '下載整組' : 'Download set'}
        </button>
        <button type="button" className={UI_BTN_SECONDARY} disabled={actions.busy} onClick={clear}>
          {zh ? '清空比較牆' : 'Clear wall'}
        </button>
      </div>
      {error && <p role="alert">{zh ? '無法下載' : 'Download failed'}</p>}
      <p className="text-sm theme-ink-muted">
        {zh
          ? '本機估分依曝光、邊緣細節和構圖（35%、35%、30%），換裝另以 20% 計入服裝色彩與紋理相似度。這些指標無法確認身分或解剖是否正確。使用 Gemini 檢查時會傳送該作品與參考圖，費用不含在生圖預算；AI 與本機評分各占一半。'
          : 'Local scores weight exposure, edge detail and framing at 35%, 35% and 30%. Outfit results give 20% to garment color and texture overlap. These signals cannot verify identity or anatomy. Gemini review sends the selected image and references, may cost extra outside the image budget and contributes half of the reviewed score.'}
      </p>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {(ranked ? order : rows).map((row) => (
          <Card
            key={rows.indexOf(row) + '-' + row.file.name}
            row={row}
            best={rows.length > 1 && row === order[0]}
            {...actions}
          />
        ))}
      </div>
    </section>
  );
}
