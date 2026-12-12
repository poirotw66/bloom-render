// @vitest-environment jsdom
import { beforeEach, describe, it, expect, vi } from 'vitest';
import { DEFAULT_MODEL } from '../constants/models';
import {
  groupUsage,
  usageDay,
  trackImageUsage,
  readUsage,
  setMonthlyBudget,
  clearMonthlyUsage,
  summarizeUsage,
} from './imageUsage';
import { readSessionSpendUsd } from './sessionSpend';
const info = { provider: 'gemini', model: DEFAULT_MODEL, tool: 'generation' };
const one = () => Promise.resolve({ costUsd: undefined });

describe('monthly image usage', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('groups by local calendar date and still combines all days for monthly tools', async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date(2026, 4, 2, 23, 59));
      await trackImageUsage(info, '1K', one);
      vi.setSystemTime(new Date(2026, 4, 3, 0, 1));
      await trackImageUsage(info, '1K', one);
      expect(usageDay()).toBe('2026-05-03');
      const rows = readUsage().rows;
      expect(rows).toHaveLength(2);
      expect(
        groupUsage(
          rows.filter((row) => row.day === usageDay()),
          'provider',
        )[0],
      ).toMatchObject({ success: 1, estimated: 0.0336 });
      expect(groupUsage(rows, 'tool')[0]).toMatchObject({ success: 2, estimated: 0.0672 });
    } finally {
      vi.useRealTimers();
    }
  });

  it('separates estimates from provider reports, including zero, and counts unknown prices', async () => {
    await trackImageUsage(info, '1K', one);
    const other = { ...info, provider: 'openrouter', model: 'google/' + info.model };
    await trackImageUsage(other, '1K', async () => ({ costUsd: 0.005 }));
    await trackImageUsage(other, '1K', async () => ({ costUsd: 0 }));
    await trackImageUsage(
      { ...other, tool: 'filter', model: 'openai/gpt-image-1' },
      undefined,
      one,
    );
    await trackImageUsage({ ...info, provider: 'demo' }, undefined, one);
    expect(readUsage().rows).toHaveLength(3);
    expect(summarizeUsage(readUsage().rows)).toMatchObject({
      success: 4,
      failed: 0,
      estimated: 0.0336,
      reported: 0.005,
      unknown: 1,
    });
    expect(readSessionSpendUsd()).toBeCloseTo(0.0386);
  });

  it('blocks unknown and over-budget requests before dispatch, including concurrent slots', async () => {
    await setMonthlyBudget(0.0336);
    const run = vi.fn(one);
    await expect(trackImageUsage({ ...info, model: 'unknown' }, undefined, run)).rejects.toThrow(
      'error.budget_unknown',
    );
    const slots = await Promise.allSettled([
      trackImageUsage(info, '1K', run),
      trackImageUsage(info, '1K', run),
    ]);
    expect(slots.map((slot) => slot.status)).toEqual(['fulfilled', 'rejected']);
    expect(run).toHaveBeenCalledOnce();
    await expect(trackImageUsage(info, '1K', run)).rejects.toThrow('error.budget_blocked');
    await clearMonthlyUsage();
    expect(readUsage()).toMatchObject({ budget: 0.0336, rows: [], pending: [] });
  });

  it('releases failed reservations, counts failures, and resets usage at a local month boundary', async () => {
    await setMonthlyBudget(0.0336);
    await expect(
      trackImageUsage(info, '1K', async () => {
        throw new Error('failed');
      }),
    ).rejects.toThrow('failed');
    await trackImageUsage(info, '1K', one);
    expect(readUsage().rows[0]).toMatchObject({ success: 1, failed: 1, estimated: 0.0336 });
    const now = new Date();
    expect(readUsage(new Date(now.getFullYear(), now.getMonth() + 1, 1))).toMatchObject({
      rows: [],
      budget: 0.0336,
    });
  });
});
