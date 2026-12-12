import { useState, useEffect } from 'react';
import { useLanguage } from '../contexts/LanguageContext';
import { useSettings } from '../contexts/SettingsContext';
import { isSupportedModel } from '../constants/models';
import { lookupImagePriceUsd } from '../constants/imagePricing';
import { isOpenAIModel, isOpenRouterModel } from '../services/imageProviders/models';
import { modelCatalog, providerOf, keyForModel, resolutionsFor } from '../utils/modelCatalog';
import {
  usageDay,
  groupUsage,
  clearMonthlyUsage,
  readUsage,
  summarizeUsage,
  setMonthlyBudget,
  USAGE_EVENT,
} from '../utils/imageUsage';
import { UI_BTN_SECONDARY, UI_INPUT, UI_CARD } from '../utils/uiClasses';

const usd = (n: number) => '$' + n.toFixed(4);
function performanceLabel(stats: ReturnType<typeof summarizeUsage>) {
  const count = stats.success + stats.failed;
  return count
    ? [
        stats.success + '/' + count,
        Math.round((100 * stats.success) / count) + '%',
        stats.success ? (stats.latencyMs / stats.success / 1000).toFixed(1) + 's' : '—',
      ].join(' · ')
    : '—';
}

export default function ModelCenter() {
  const zh = useLanguage().language === 'zh-TW';
  const settings = useSettings();
  const [ledger, setLedger] = useState(() => readUsage());
  const [budget, setBudget] = useState<string>();
  const [day, setDay] = useState('');
  const [groupBy, setGroupBy] = useState('detail');
  const [status, setStatus] = useState('');
  const [resolution, setResolution] = useState('1K');
  const [priority, setPriority] = useState('cost');
  useEffect(() => {
    const refresh = () => setLedger(readUsage());
    window.addEventListener(USAGE_EVENT, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(USAGE_EVENT, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);
  const total = summarizeUsage(ledger.rows);
  const today = usageDay();
  const days = [...new Set([today, ...ledger.rows.map((row) => row.day)])].sort().reverse();
  const date = days.includes(day) ? day : '';
  const rows = date ? ledger.rows.filter((row) => row.day === date) : ledger.rows;
  const period = summarizeUsage(rows);
  const groups = groupUsage(rows, groupBy);
  const spend = total.reported + total.estimated;
  const pending = ledger.pending.reduce((n, entry) => n + entry.amount, 0);
  const choices = modelCatalog
    .filter((model) => resolutionsFor(model).includes(resolution))
    .map((model) => {
      const stats = summarizeUsage(rows.filter((row) => row.model === model));
      const price = lookupImagePriceUsd(model, resolution);
      const score =
        priority === 'cost' ? price : stats.success ? stats.latencyMs / stats.success : undefined;
      return { model, stats, price, score, ready: !!keyForModel(settings, model)?.trim() };
    })
    .sort((a, b) => (a.score ?? Infinity) - (b.score ?? Infinity));
  const best = choices.find((choice) => choice.ready && choice.score !== undefined);
  const select = (model: string) => {
    if (isOpenAIModel(model)) settings.setOpenAIModel(model);
    else if (isOpenRouterModel(model)) settings.setOpenRouterModel(model);
    else if (isSupportedModel(model)) settings.setModel(model);
    settings.setImageProvider(providerOf(model));
  };
  return (
    <section className={UI_CARD + ' p-4 text-left space-y-4 theme-ink text-sm'}>
      <h2 className="font-semibold text-lg">
        {zh ? '模型與成本' : 'Models & spending'} · {ledger.month}
      </h2>
      <div className="grid gap-1 tabular-nums">
        <strong>
          {usd(spend)} {ledger.budget ? '/ ' + usd(ledger.budget) : ''}
        </strong>
        {ledger.budget > 0 && (
          <progress className="w-full" max={ledger.budget} value={spend + pending} />
        )}
        {ledger.budget > 0 && spend + pending >= 0.8 * ledger.budget && (
          <p role="status">{zh ? '已使用至少 80% 預算' : 'At least 80% of the budget is in use'}</p>
        )}
        <p>
          {zh ? '供應商回報' : 'Reported'} {usd(total.reported)} · {zh ? '估算' : 'Estimated'}{' '}
          {usd(total.estimated)} · {zh ? '價格未知' : 'Unpriced'} × {total.unknown}
        </p>
        {!!pending && (
          <p>
            {zh ? '處理中' : 'In progress'} {usd(pending)}
          </p>
        )}
      </div>
      <form
        className="flex flex-wrap gap-2 items-end"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await setMonthlyBudget(Number(budget ?? ledger.budget));
            setBudget(undefined);
            setStatus(zh ? '已儲存' : 'Saved');
          } catch {
            setStatus(
              zh ? '無法儲存，請檢查瀏覽器儲存空間' : 'Unable to save. Check browser storage.',
            );
          }
        }}
      >
        <label className="flex-1">
          {zh ? '每月圖片預算（美元，0 為關閉）' : 'Monthly image budget (USD, 0 disables)'}
          <input
            className={UI_INPUT}
            min="0"
            step="0.0001"
            type="number"
            required
            value={budget ?? ledger.budget}
            onChange={(e) => {
              setBudget(e.target.value);
              setStatus('');
            }}
          />
        </label>
        <button className={UI_BTN_SECONDARY}>{zh ? '儲存預算' : 'Save budget'}</button>
        {status && <span role="status">{status}</span>}
      </form>
      <p className="theme-ink-muted">
        {zh
          ? '此瀏覽器按月統計。啟用後會阻擋超出預算或價格未知的生圖。估算只含輸出，實際帳單可能更高。'
          : 'This browser tracks the current month. A budget blocks over-limit and unpriced images. Estimates include image output only. Actual charges may be higher.'}
      </p>
      <label className="block">
        {zh ? '用量統計範圍' : 'Usage period'}
        <select className={UI_INPUT} value={date} onChange={(e) => setDay(e.target.value)}>
          <option value="">{zh ? '本月' : 'This month'}</option>
          {days.map((value) => (
            <option key={value} value={value}>
              {value === today ? (zh ? '今日 · ' : 'Today · ') : ''}
              {value}
            </option>
          ))}
        </select>
      </label>
      {date && (
        <p className="tabular-nums">
          {date} · {zh ? '回報' : 'Reported'} {usd(period.reported)} · {zh ? '估算' : 'Estimated'}{' '}
          {usd(period.estimated)} · {zh ? '價格未知' : 'Unpriced'} × {period.unknown}
        </p>
      )}
      <details>
        <summary className="cursor-pointer font-semibold">
          {zh ? '用量明細' : 'Usage breakdown'} · {performanceLabel(period)}
        </summary>
        <p className="theme-ink-muted">
          {zh
            ? '成功次數 / 總次數 · 成功率 · 平均成功耗時'
            : 'Successes / attempts · success rate · mean success time'}
        </p>
        {!rows.length && <p>{zh ? '所選期間尚無資料' : 'No requests in this period'}</p>}
        {!!rows.length && (
          <select
            className={UI_INPUT}
            aria-label={zh ? '分組' : 'Group by'}
            value={groupBy}
            onChange={(e) => setGroupBy(e.target.value)}
          >
            <option value="detail">{zh ? '所有明細' : 'All details'}</option>
            <option value="provider">{zh ? '供應商' : 'Provider'}</option>
            <option value="model">{zh ? '模型' : 'Model'}</option>
            <option value="tool">{zh ? '工具' : 'Tool'}</option>
          </select>
        )}
        {groups.map((r) => {
          return (
            <div className="border-t theme-border py-2 break-words" key={r.label}>
              <strong>{r.label}</strong>
              <p>{performanceLabel(r)}</p>
              <p>
                {zh ? '回報' : 'Reported'} {usd(r.reported)} · {zh ? '估算' : 'Estimated'}{' '}
                {usd(r.estimated)} · {zh ? '未知' : 'Unpriced'} × {r.unknown}
              </p>
            </div>
          );
        })}
        {!!ledger.rows.length && (
          <button
            type="button"
            className={UI_BTN_SECONDARY}
            onClick={async () => {
              if (
                !window.confirm(
                  zh
                    ? '清除本月統計並重設預算用量？進行中的請求仍會記錄。'
                    : 'Clear monthly totals and reset usage against your budget? Pending requests will still count.',
                )
              )
                return;
              try {
                await clearMonthlyUsage();
                setStatus(zh ? '本月紀錄已清除' : 'Monthly usage cleared');
              } catch {
                setStatus(zh ? '無法清除紀錄' : 'Could not clear usage');
              }
            }}
          >
            {zh ? '清除本月統計' : 'Clear monthly usage'}
          </button>
        )}
      </details>
      <h3 className="font-semibold">{zh ? '依需求選擇模型' : 'Choose a model'}</h3>
      <div className="grid sm:grid-cols-2 gap-2">
        <select
          aria-label={zh ? '解析度' : 'Resolution'}
          className={UI_INPUT}
          value={resolution}
          onChange={(e) => setResolution(e.target.value)}
        >
          {['1K', '2K', '4K'].map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
        <select
          aria-label={zh ? '排序' : 'Rank by'}
          className={UI_INPUT}
          value={priority}
          onChange={(e) => setPriority(e.target.value)}
        >
          <option value="cost">{zh ? '預估單價低至高' : 'Lowest estimated price'}</option>
          <option value="speed">{zh ? '平均耗時短至長' : 'Fastest in period'}</option>
        </select>
      </div>
      <p className="theme-ink-muted">
        {zh
          ? '解析度僅供篩選。時間取自所選期間所有尺寸的成功紀錄。'
          : 'Resolution filters the list only. Times include successful requests at all sizes in this period.'}
      </p>
      {choices.map(({ model, price, stats, ready }) => (
        <div className="flex items-center flex-wrap gap-2 border-t theme-border pt-3" key={model}>
          <div className="flex-1 min-w-36 break-words">
            {best?.model === model && (
              <p className="brand-text-strong font-semibold">{zh ? '推薦' : 'Recommended'}</p>
            )}
            <strong>
              {providerOf(model)} / {model}
            </strong>
            <p>
              {price === undefined ? (zh ? '價格未知' : 'Price unknown') : usd(price)} ·{' '}
              {performanceLabel(stats)}
            </p>
          </div>
          <button
            type="button"
            className={UI_BTN_SECONDARY}
            disabled={!ready || settings.effectiveModel === model}
            onClick={() => select(model)}
          >
            {settings.effectiveModel === model
              ? zh
                ? '使用中'
                : 'Current'
              : ready
                ? zh
                  ? '選用'
                  : 'Select'
                : zh
                  ? '需金鑰'
                  : 'Key required'}
          </button>
        </div>
      ))}
    </section>
  );
}
