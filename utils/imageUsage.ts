import { lookupImagePriceUsd } from '../constants/imagePricing';
import { recordSessionSpendUsd } from './sessionSpend';

export const USAGE_KEY = 'bloomrender.imageUsage.v1';
export const USAGE_EVENT = 'bloomrender:usage';
type RequestInfo = { provider: string; model: string; tool: string };
export type UsageRow = RequestInfo & {
  day: string;
  success: number;
  failed: number;
  latencyMs: number;
  reported: number;
  estimated: number;
  unknown: number;
};
type Reservation = { id: string; amount: number; expires: number };
type Ledger = {
  month: string;
  budget: number;
  rows: UsageRow[];
  pending: Reservation[];
};

const valid = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0;
export function usageDay(now = new Date()) {
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-');
}
export function readUsage(now = new Date()): Ledger {
  const month = usageDay(now).slice(0, 7);
  const empty = { month, rows: [], pending: [], budget: 0 };
  try {
    const saved: Ledger = JSON.parse(localStorage.getItem(USAGE_KEY) || '{}');
    if (valid(saved.budget)) empty.budget = saved.budget;
    if (saved.month !== month) return empty;
    return {
      ...empty,
      rows: saved.rows.filter(
        (row) =>
          [row.provider, row.model, row.tool, row.day].every(
            (value) => typeof value === 'string',
          ) &&
          [row.success, row.failed, row.latencyMs, row.reported, row.estimated, row.unknown].every(
            valid,
          ),
      ),
      pending: saved.pending.filter(
        (entry) => valid(entry.amount) && entry.expires > now.getTime(),
      ),
    };
  } catch {
    return empty;
  }
}

export function summarizeUsage(rows: UsageRow[]) {
  return rows.reduce(
    (total, row) => ({
      success: total.success + row.success,
      failed: total.failed + row.failed,
      latencyMs: total.latencyMs + row.latencyMs,
      reported: total.reported + row.reported,
      estimated: total.estimated + row.estimated,
      unknown: total.unknown + row.unknown,
    }),
    { success: 0, failed: 0, latencyMs: 0, reported: 0, estimated: 0, unknown: 0 },
  );
}

export function groupUsage(rows: UsageRow[], groupBy: string) {
  const groups = new Map<string, UsageRow[]>();
  for (const row of rows) {
    const key =
      groupBy === 'provider'
        ? row.provider
        : groupBy === 'model'
          ? row.provider + ' / ' + row.model
          : groupBy === 'tool'
            ? row.tool
            : row.tool + ' · ' + row.provider + ' / ' + row.model;
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  }
  return [...groups].map(([label, items]) => ({ label, ...summarizeUsage(items) }));
}

// Serialize just the ledger updates across tabs, never the provider requests.
async function update(change: (ledger: Ledger) => void, requireSave = false) {
  const apply = () => {
    const ledger = readUsage();
    change(ledger);
    try {
      localStorage.setItem(USAGE_KEY, JSON.stringify(ledger));
      window.dispatchEvent(new Event(USAGE_EVENT));
    } catch {
      if (requireSave || ledger.budget) throw new Error('error.budget_blocked');
    }
  };
  if (typeof navigator !== 'undefined' && navigator.locks)
    return navigator.locks.request(USAGE_KEY, apply);
  apply();
}

export function setMonthlyBudget(budget: number) {
  if (!valid(budget)) throw new RangeError('Invalid monthly budget');
  return update((ledger) => {
    ledger.budget = budget;
  }, true);
}

export function clearMonthlyUsage() {
  return update((ledger) => {
    ledger.rows = [];
  }, true);
}

export async function trackImageUsage<T extends { costUsd?: number }>(
  request: RequestInfo,
  resolution: string | undefined,
  generate: () => Promise<T>,
): Promise<T> {
  if (request.provider === 'demo') return generate();
  const estimate = lookupImagePriceUsd(request.model, resolution);
  const id = Date.now() + '-' + Math.random();
  await update((ledger) => {
    const total = summarizeUsage(ledger.rows);
    const reserved = ledger.pending.reduce((sum, item) => sum + item.amount, 0);
    if (ledger.budget) {
      if (estimate === undefined) throw new Error('error.budget_unknown');
      if (total.estimated + total.reported + reserved + estimate > ledger.budget + 1e-10)
        throw new Error('error.budget_blocked');
    }
    // Discard stale holds if the browser closes before the request finishes.
    ledger.pending.push({ id, amount: estimate ?? 0, expires: Date.now() + 15 * 60 * 1000 });
  });
  const start = performance.now();
  let result: T | undefined;
  try {
    result = await generate();
    return result;
  } finally {
    const elapsed = performance.now() - start;
    const reported = valid(result?.costUsd) ? result.costUsd : undefined;
    const cost = reported ?? estimate;
    if (result && cost) recordSessionSpendUsd(cost);
    await update((ledger) => {
      ledger.pending = ledger.pending.filter((entry) => entry.id !== id);
      const day = usageDay();
      let row = ledger.rows.find(
        (r) =>
          r.day === day &&
          r.model === request.model &&
          r.provider === request.provider &&
          r.tool === request.tool,
      );
      if (!row) {
        row = { ...request, day, ...summarizeUsage([]) };
        ledger.rows.push(row);
      }
      if (result) {
        row.success++;
        row.latencyMs += elapsed;
        if (reported !== undefined) row.reported += reported;
        else if (estimate !== undefined) row.estimated += estimate;
        else row.unknown++;
      } else row.failed++;
    }).catch(() => {}); // A storage failure must never cause a paid retry.
  }
}
