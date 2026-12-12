import { useState, useRef, useEffect } from 'react';
import { useLanguage } from '../../contexts/LanguageContext';
import { useSettings } from '../../contexts/SettingsContext';
import { useHistoryReplay } from '../../hooks/useHistoryReplay';
import { useToolImage } from '../../hooks/useToolImage';
import { addToHistory } from '../../hooks/useHistory';
import { buildHistoryOptions } from '../../utils/historyOptions';
import { dataURLtoFile } from '../../utils/fileUtils';
import { validateImageUploadMessage } from '../../utils/imageValidation';
import { modelCatalog, providerOf, keyForModel } from '../../utils/modelCatalog';
import {
  UI_CARD,
  UI_INPUT,
  UI_BTN_SECONDARY,
  UI_BTN_PRIMARY,
  UI_PAGE_WIDE,
  uiOption,
} from '../../utils/uiClasses';
import { runImageGeneration } from '../../services/gemini/runImageGeneration';
import { formatApiErrorMessage } from '../../services/gemini/shared';
import { providerCapabilities } from '../../services/imageProviders/capabilities';
import type { ImageResolution } from '../../services/imageProviders/models';
import PromptVersions from '../../components/PromptVersions';
import CharacterProfiles from '../../components/CharacterProfiles';
import ApiKeyNotice from '../../components/ApiKeyNotice';
import { modes, makeSeries, type Output, type Mode, type Reference } from './series';
import { inspect, visualMatch, type Metrics } from './analysis';
import { reviewImage } from './audit';
import ComparisonWall, { Preview } from './ComparisonWall';

const cache = new WeakMap<File, Promise<Metrics>>();
async function metrics(file: File) {
  const existing = cache.get(file);
  if (existing) return existing;
  const job = inspect(file);
  cache.set(file, job);
  return job;
}
async function analyze(file: File, references: Reference[], garment?: File) {
  const result = await metrics(file);
  const views = [];
  for (const view of references)
    views.push({ metrics: await metrics(view.file), weight: view.weight });
  return {
    file,
    references,
    metrics: result,
    match: visualMatch(result, views),
    garment,
    garmentMatch: garment
      ? visualMatch(result, [{ metrics: await metrics(garment), weight: 1 }])
      : undefined,
  };
}

export default function QualityPage() {
  const { language, t } = useLanguage();
  const zh = language === 'zh-TW';
  const l = (en: string, tw: string) => (zh ? tw : en);
  const settings = useSettings();
  const labels = zh
    ? ['本機比較', '多套換裝', '多場景寫真', '商品情境', '模型基準測試']
    : [
        'Local comparison',
        'Outfit comparison',
        'Portrait series',
        'Product scenes',
        'Model benchmark',
      ];
  const [mode, setMode] = useState<Mode>('compare');
  const [views, setViews] = useState<Reference[]>([]);
  const [outfits, setOutfits] = useState<File[]>([]);
  const [rows, setRows] = useState<Output[]>([]);
  const [scenes, setScenes] = useState(
    l(
      'Daylight studio\nRiverside at sunset\nA quiet courtyard',
      '自然光攝影棚\n日落河畔\n安靜庭院',
    ),
  );
  const [prompt, setPrompt] = useState('');
  const [negative, setNegative] = useState('');
  const [preserve, setPreserve] = useState(true);
  const [size, setSize] = useState<ImageResolution>('1K');
  const [ratio, setRatio] = useState('1:1');
  const [models, setModels] = useState<string[]>([]);
  const [timeout, setSeconds] = useState(120);
  const [interrupted, setInterrupted] = useState<{
    views: Reference[];
    outfits: File[];
    signature: string;
    next: number;
  }>();
  const [progress, setProgress] = useState('');
  const [error, fail] = useState('');
  const active = useRef<AbortController | null>(null);
  const busy = !!progress;
  useEffect(() => () => active.current?.abort(), []);
  useToolImage((file) => {
    setViews([{ file, weight: 100 }]);
    void run(async (signal) => {
      const output = await analyze(file, []);
      signal.throwIfAborted();
      setRows((old) => [...old.slice(-23), { ...output, label: file.name }]);
    });
  });
  useHistoryReplay((payload) => {
    if (payload.type !== 'quality' || !payload.sourceBlob) return;
    const opts = payload.options ?? {};
    const next = modes.find((m) => m === opts.mode) ?? 'portraits';
    const refs = payload.references ?? [];
    const files = [
      new File([payload.sourceBlob], 'reference.png', { type: payload.sourceBlob.type }),
      ...refs
        .filter((r) => r.role === 'person')
        .map((r) => new File([r.blob], r.name, { type: r.blob.type })),
    ];
    const weights = Array.isArray(opts.weights) ? opts.weights : [];
    setViews(
      files.slice(0, 4).map((file, i) => ({
        file,
        weight: Number.isFinite(weights[i]) ? Math.min(100, Math.max(0, weights[i])) : 100,
      })),
    );
    setOutfits(
      refs
        .filter((r) => r.role === 'clothing')
        .map((r) => new File([r.blob], r.name, { type: r.blob.type }))
        .slice(0, 8),
    );
    setMode(next);
    if (typeof opts.prompt === 'string') setPrompt(opts.prompt);
    if (typeof opts.negative === 'string') setNegative(opts.negative);
    if (typeof opts.scene === 'string' && ['portraits', 'products'].includes(next))
      setScenes(opts.scene);
    if (typeof opts.preserve === 'boolean') setPreserve(opts.preserve);
    if (opts.size === '1K' || opts.size === '2K' || opts.size === '4K') setSize(opts.size);
    if (typeof opts.ratio === 'string' && ['1:1', '3:4', '4:3', '16:9'].includes(opts.ratio))
      setRatio(opts.ratio);
  });
  const local = mode === 'compare';
  const selected =
    mode === 'benchmark' ? models : settings.isDemoMode ? [] : [settings.effectiveModel];
  const allJobs = makeSeries({
    mode,
    views,
    outfits,
    prompt,
    scenes,
    preserve,
    models: selected,
    size,
  });
  // Keep paid successes out of retries. A deliberate input change starts a different series.
  const signature = JSON.stringify([
    mode,
    prompt,
    negative,
    scenes,
    preserve,
    size,
    ratio,
    selected,
  ]);
  const retry =
    interrupted?.views === views &&
    interrupted.outfits === outfits &&
    interrupted.signature === signature
      ? interrupted
      : undefined;
  const start = retry?.next ?? 0;
  const plan = allJobs.slice(start);
  const hasKey = (model: string) => !!keyForModel(settings, model)?.trim();
  const invalid =
    !plan.length ||
    settings.isDemoMode ||
    plan.some((job) => !job.compatible || !hasKey(job.model)) ||
    (mode === 'benchmark' && models.length < 2);
  const known = plan.every((job) => job.estimate !== undefined);
  const cost = plan.reduce((sum, job) => sum + (job.estimate ?? 0), 0);
  const run = async (action: (signal: AbortSignal) => Promise<void>) => {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setProgress(l('Processing…', '處理中…'));
    fail('');
    try {
      await action(controller.signal);
    } catch (err) {
      if (!controller.signal.aborted) fail(formatApiErrorMessage(err, t));
    } finally {
      active.current = null;
      setProgress('');
    }
  };
  const upload = (label: string, kind: 'views' | 'outfits' | 'compare') => (
    <label className="block text-sm font-medium">
      {label}
      <input
        type="file"
        className={UI_INPUT + ' mt-1'}
        multiple
        accept="image/png,image/jpeg,image/webp"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = '';
          void run(async (signal) => {
            const limit =
              kind === 'views'
                ? 4 - views.length
                : kind === 'outfits'
                  ? 8 - outfits.length
                  : 24 - rows.length;
            if (files.length > limit) {
              fail(l('Remaining spaces: ', '剩餘名額：') + Math.max(0, limit));
              return;
            }
            for (const file of files) {
              const problem = await validateImageUploadMessage(file, t);
              if (problem) {
                fail(problem);
                return;
              }
              signal.throwIfAborted();
            }
            if (kind === 'views')
              setViews([...views, ...files.map((file) => ({ file, weight: 100 }))]);
            else if (kind === 'outfits') setOutfits([...outfits, ...files]);
            else
              for (const file of files) {
                const output = await analyze(
                  file,
                  views.filter((r) => r.weight),
                );
                signal.throwIfAborted();
                setRows((old) => [...old, { ...output, label: file.name }]);
              }
          });
        }}
      />
    </label>
  );
  const generate = () =>
    void run(async (signal) => {
      if (invalid || plan.length + rows.length > 24) return;
      const runId = crypto.randomUUID();
      for (const [index, job] of plan.entries()) {
        signal.throwIfAborted();
        setProgress(l('Generating ', '生成中 ') + (index + 1) + ' / ' + plan.length);
        const service = {
          provider: job.provider,
          model: job.model,
          apiKey: keyForModel(settings, job.model),
          abortSignal: signal,
        };
        const started = performance.now();
        let reported: number | undefined;
        setInterrupted({ views, outfits, signature, next: start + index });
        const url = await runImageGeneration({
          requestId: runId + '-' + index,
          context: 'quality-' + mode,
          settings: service,
          images: job.images,
          prompt: job.description,
          negativePrompt: negative,
          aspectRatio: ratio,
          imageSize: size,
          timeoutMs: timeout * 1000,
          onCost: (value) => {
            reported = value;
          },
        });
        setInterrupted(
          index + 1 === plan.length
            ? undefined
            : { views, outfits, signature, next: start + index + 1 },
        );
        const ms = Math.round(performance.now() - started);
        signal.throwIfAborted();
        const file = dataURLtoFile(url, 'series-' + (rows.length + index + 1) + '.png');
        const refs = job.references
          .slice(1)
          .map((view) => ({ role: 'person' as const, blob: view.file, name: view.file.name }));
        void addToHistory(
          'quality',
          url,
          buildHistoryOptions('quality', service, {
            mode,
            prompt,
            negative,
            scene: job.label,
            size,
            ratio,
            preserve,
            weights: job.references.map((view) => view.weight),
            resolvedPrompt: job.description,
          }),
          job.images[0],
          [
            ...refs,
            ...(job.garment
              ? [{ role: 'clothing' as const, blob: job.garment, name: job.garment.name }]
              : []),
          ],
        ).catch(() =>
          fail(l('History storage failed. Download the result.', '無法儲存歷史，請下載作品。')),
        );
        const analyzed = await analyze(file, job.references, job.garment);
        signal.throwIfAborted();
        setRows((old) => [
          ...old,
          {
            ...analyzed,
            label: job.label,
            model: job.model,
            ms,
            cost: reported ?? job.estimate,
            reported: reported !== undefined,
          },
        ]);
      }
    });
  const review = (row: Output) =>
    void run(async (signal) => {
      const audit = await reviewImage(row, zh, settings.toServiceSettings(signal));
      signal.throwIfAborted();
      setRows((old) => old.map((item) => (item === row ? { ...row, audit } : item)));
    });
  return (
    <div className={UI_PAGE_WIDE + ' theme-surface theme-border theme-ink space-y-5'}>
      <h1 className="text-2xl font-semibold">{l('Quality & series', '品質與系列生成')}</h1>
      <fieldset disabled={busy} className="min-w-0 space-y-4">
        <div className="flex flex-wrap gap-2">
          {modes.map((item, i) => (
            <button
              key={item}
              type="button"
              className={uiOption(item === mode)}
              aria-pressed={item === mode}
              onClick={() => {
                setMode(item);
                fail('');
              }}
            >
              {labels[i]}
            </button>
          ))}
        </div>
        <div className="grid md:grid-cols-2 gap-4">
          <section className={UI_CARD + ' p-4 min-w-0 space-y-3'}>
            <h2 className="text-lg font-semibold">
              {mode === 'products'
                ? l('Product views', '商品角度')
                : l('Subject references', '主體參考')}
            </h2>
            {upload(
              l('Add up to 4 views', '新增角度（最多 4 張）') +
                (local ? l(' · optional', ' · 選填') : ''),
              'views',
            )}
            <p className="theme-ink-muted text-sm">
              {l(
                'Weights are relative prompt instructions. Zero excludes a view. Changes apply to new comparisons.',
                '權重以相對比例寫入提示詞，設為 0 即排除。變更適用於新比較。',
              )}
            </p>
            <div className="grid grid-cols-2 gap-3">
              {views.map(({ file, weight }, i) => (
                <div key={i} className="min-w-0">
                  <Preview file={file} />
                  <label className="block">
                    {l('Weight ', '權重 ')}
                    {i + 1} · {weight}
                    <input
                      type="range"
                      value={weight}
                      min={0}
                      max={100}
                      className="w-full"
                      onChange={(e) =>
                        setViews(
                          views.map((view, j) =>
                            i === j ? { ...view, weight: Number(e.target.value) } : view,
                          ),
                        )
                      }
                    />
                  </label>
                  <button
                    type="button"
                    className="underline text-sm"
                    onClick={() => setViews(views.filter((_, j) => j !== i))}
                  >
                    {l('Remove view', '移除角度')}
                  </button>
                </div>
              ))}
            </div>
            {mode !== 'products' && (
              <CharacterProfiles
                disabled={busy}
                onUse={(file, description) => {
                  setViews([{ file, weight: 100 }]);
                  setPrompt((current) => [current, description].filter(Boolean).join('\n'));
                }}
              />
            )}
            {mode === 'outfits' && (
              <>
                {upload(l('Garments · up to 8', '服裝（最多 8 套）'), 'outfits')}
                <div className="grid grid-cols-2 gap-2">
                  {outfits.map((file, i) => (
                    <button
                      type="button"
                      key={i}
                      className="text-sm"
                      onClick={() => setOutfits(outfits.filter((_, j) => j !== i))}
                    >
                      <Preview file={file} />
                      {l('Remove outfit ', '移除服裝 ')}
                      {i + 1}
                    </button>
                  ))}
                </div>
              </>
            )}
          </section>
          <section className={UI_CARD + ' p-4 min-w-0 space-y-3 text-sm'}>
            {local ? (
              <>
                <h2 className="text-lg font-semibold">
                  {l('Score existing images', '評估現有作品')}
                </h2>
                <p>
                  {l(
                    'Local inspection never sends files to a provider. Add references first to compare overall color and texture. For face, hand and character review, configure Gemini and explicitly request a review below.',
                    '本機檢查不會送出檔案。先加入參考圖再比較整體色彩與紋理。臉部、手部與角色檢查須設定 Gemini，並在下方主動送出。',
                  )}
                </p>
                {upload(l('Results to compare · up to 24', '待比較作品（最多 24 張）'), 'compare')}
              </>
            ) : (
              <>
                <ApiKeyNotice inline />
                <label className="block">
                  {l('Creative brief', '畫面描述')}
                  <textarea
                    className={UI_INPUT}
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                  />
                </label>
                <label className="block">
                  {l('Negative prompt', '負面提示詞')}
                  <input
                    className={UI_INPUT}
                    value={negative}
                    onChange={(e) => setNegative(e.target.value)}
                  />
                </label>
                <p className="theme-ink-muted">
                  {l(
                    'Exclusions are appended as text for these models.',
                    '目前模型以文字指令套用排除條件。',
                  )}
                </p>
                <PromptVersions
                  prompt={prompt}
                  negative={negative}
                  restore={(text, avoid) => {
                    setPrompt(text);
                    setNegative(avoid);
                  }}
                />
                {['portraits', 'products'].includes(mode) && (
                  <label className="block">
                    {l('Scenes · one per line, up to 12', '情境（每行一個，最多 12 個）')}
                    <textarea
                      rows={4}
                      className={UI_INPUT}
                      value={scenes}
                      onChange={(e) => setScenes(e.target.value)}
                    />
                  </label>
                )}
                <label className="block">
                  <input
                    type="checkbox"
                    checked={preserve}
                    onChange={(e) => setPreserve(e.target.checked)}
                  />{' '}
                  {l('Preserve fabric, seams, patterns and logos', '保留布料、車縫線、圖案與標誌')}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <label>
                    {l('Ratio', '比例')}
                    <select
                      className={UI_INPUT}
                      value={ratio}
                      onChange={(e) => setRatio(e.target.value)}
                    >
                      {['1:1', '3:4', '4:3', '16:9'].map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {l('Size', '尺寸')}
                    <select
                      className={UI_INPUT}
                      value={size}
                      onChange={(e) => setSize(e.target.value as ImageResolution)}
                    >
                      {['1K', '2K', '4K'].map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {l('Timeout (s)', '逾時（秒）')}
                    <select
                      className={UI_INPUT}
                      value={timeout}
                      onChange={(e) => setSeconds(Number(e.target.value))}
                    >
                      {[60, 120, 240, 360].map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </label>
                </div>
                {mode === 'benchmark' && (
                  <p>
                    {l(
                      'Choose at least two configured models. Each receives the same prompt and views.',
                      '至少選兩個已設定的模型。各模型會收到同一組提示詞與參考圖。',
                    )}
                  </p>
                )}
                {(mode === 'benchmark' ? modelCatalog : selected).map((model) => {
                  const caps = providerCapabilities(providerOf(model), model);
                  return (
                    <label className="block break-words" key={model}>
                      {mode === 'benchmark' && (
                        <input
                          type="checkbox"
                          disabled={!hasKey(model)}
                          checked={models.includes(model)}
                          onChange={(e) =>
                            setModels(
                              e.target.checked
                                ? [...models, model]
                                : models.filter((m) => m !== model),
                            )
                          }
                        />
                      )}{' '}
                      {caps.provider} / {model} · {caps.resolutions.join(', ')}{' '}
                      {caps.aspectMode === 'orientation' ? l('fixed shapes', '固定方向尺寸') : ''}
                      {!hasKey(model) && l(' · Key required', ' · 需金鑰')}
                    </label>
                  );
                })}
                {settings.isDemoMode ? (
                  <p>
                    {l('Choose a cloud provider for generation.', '請切換雲端供應商以生成圖片。')}
                  </p>
                ) : (
                  <>
                    <p>
                      {l(
                        'Generation sends views, prompts and selected garments to the listed providers. A timeout or cancellation may still incur charges.',
                        '生圖會傳送角度、提示詞及選定服裝至列出的供應商。逾時或取消仍可能計費。',
                      )}
                    </p>
                    {plan.some((job) => !job.compatible) && (
                      <p role="alert">
                        {l('Choose a supported resolution.', '請選擇支援的尺寸。')}
                      </p>
                    )}
                    {plan.length + rows.length > 24 && (
                      <p>{l('Remove items from the wall first.', '請先移除部分比較項目。')}</p>
                    )}
                    {retry && !busy && (
                      <p role="status">
                        {l(
                          'Completed outputs are skipped. Retrying an interrupted request may incur another charge.',
                          '已完成作品不會重送。重試中斷的請求可能再次計費。',
                        )}
                      </p>
                    )}
                    <button
                      type="button"
                      disabled={invalid || plan.length + rows.length > 24}
                      className={UI_BTN_PRIMARY}
                      onClick={generate}
                    >
                      {retry ? l('Retry remaining', '重試未完成項目') : l('Generate', '生成')} ×{' '}
                      {plan.length} ·{' '}
                      {known ? '≈ $' + cost.toFixed(4) : l('Price unknown', '價格未知')}
                    </button>
                  </>
                )}
              </>
            )}
          </section>
        </div>
      </fieldset>
      {busy && (
        <div role="status">
          {progress}{' '}
          <button
            type="button"
            className={UI_BTN_SECONDARY}
            onClick={() => active.current?.abort()}
          >
            {l('Cancel', '取消')}
          </button>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      <ComparisonWall
        rows={rows}
        busy={busy}
        review={review}
        clear={() => setRows([])}
        remove={(row) => setRows(rows.filter((item) => item !== row))}
      />
    </div>
  );
}
