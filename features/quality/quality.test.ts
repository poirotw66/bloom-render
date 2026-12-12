// @vitest-environment jsdom
import { it, expect, describe } from 'vitest';
import { measure, visualMatch, parseAudit } from './analysis';
import { makeSeries, benchmarkReport, type Plan } from './series';
import { DEFAULT_MODEL } from '../../constants/models';
const photo = new File(['a'], 'a.png', { type: 'image/png' });
const garment = new File(['b'], 'b.png', { type: 'image/png' });
const plan: Plan = {
  mode: 'portraits',
  models: [DEFAULT_MODEL],
  size: '1K',
  views: [{ file: photo, weight: 100 }],
  outfits: [garment],
  scenes: 'Sky\n\nSea',
  prompt: 'Green coat',
  preserve: true,
};

describe('quality scoring and comparisons', () => {
  it('penalizes clipping and flat frames, weights visual overlap, and omits private fields in reports', () => {
    const black = measure(new Uint8ClampedArray([0, 0, 0, 255]), 1, 1);
    const white = measure(new Uint8ClampedArray([255, 255, 255, 255]), 1, 1);
    const textured = measure(new Uint8ClampedArray([48, 48, 48, 255, 154, 154, 154, 255]), 2, 1);
    expect(black.score).toBeLessThan(textured.score);
    expect(
      visualMatch(black, [
        { weight: 10, metrics: white },
        { weight: 90, metrics: black },
      ]),
    ).toBeGreaterThan(
      visualMatch(black, [
        { weight: 90, metrics: white },
        { weight: 10, metrics: black },
      ])!,
    );
    expect(visualMatch(black, [])).toBeUndefined();
    const report = benchmarkReport([
      {
        file: photo,
        label: 'private',
        references: plan.views,
        metrics: textured,
        reported: true,
        cost: 0,
        model: DEFAULT_MODEL,
      },
    ]);
    expect(report[0]).toMatchObject({ source: 'provider', usd: 0 });
    expect(JSON.stringify(report)).not.toMatch(/private|a\.png/);
  });
  it('rejects malformed and out-of-range reviews', () => {
    const response = {
      score: 80,
      face: 'ok',
      hands: 'not visible',
      composition: 'ok',
      consistency: 'ok',
      preservation: 'ok',
    };
    expect(parseAudit(JSON.stringify(response))).toEqual(response);
    expect(() => parseAudit(JSON.stringify({ ...response, score: 500 }))).toThrow();
    expect(() => parseAudit(JSON.stringify({ ...response, face: 4 }))).toThrow();
  });
  it('sends only non-zero views, once per scene or garment, maintaining image order', () => {
    expect(makeSeries(plan)).toHaveLength(2);
    const jobs = makeSeries({
      ...plan,
      mode: 'outfits',
      views: [{ file: garment, weight: 0 }, ...plan.views],
      outfits: [garment, photo],
    });
    expect(jobs).toHaveLength(2);
    expect(jobs[0].images).toEqual([photo, garment]);
    expect(jobs[0].description).toContain('priority 100%');
    expect(jobs[0].description).toContain('pattern alignment');
    expect(makeSeries({ ...plan, views: [] })).toEqual([]);
    expect(makeSeries({ ...plan, mode: 'products' })[0].description).toContain('product geometry');
  });
  it('gives each selected model the same prompt and reports unsupported settings', () => {
    const jobs = makeSeries({
      ...plan,
      mode: 'benchmark',
      models: [DEFAULT_MODEL, 'gpt-image-2.6-flare'],
      size: '4K',
    });
    expect(jobs.map((j) => j.compatible)).toEqual([false, true]);
    expect(jobs[0].description).toBe(jobs[1].description);
    expect(jobs[1].estimate).toBeUndefined();
  });
});
