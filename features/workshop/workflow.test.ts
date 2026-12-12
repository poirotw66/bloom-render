import { describe, it, expect } from 'vitest';
import { bestWindow, parseSteps, step } from './workflow';
describe('Workshop', () => {
  it('prefers the most detailed region, then center on ties', () => {
    expect(bestWindow([0, 0, 0, 0, 0], 3)).toBe(1);
    expect(bestWindow([0, 1, 0, 1, 7], 2)).toBe(3);
  });
  it('validates restored workflows before rendering any canvas', () => {
    const steps = [step('brand'), step('extend')];
    expect(parseSteps(steps)).toEqual(steps);
    for (const raw of [
      [],
      [{}],
      [{ ...steps[1], padding: 9999 }],
      [{ ...steps[0], format: 'constructor' }],
      Array(11).fill(steps[0]),
    ])
      expect(() => parseSteps(raw)).toThrow();
  });
});
