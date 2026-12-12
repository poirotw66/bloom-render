import { expect, it } from 'vitest';
import { execute, invalidate, template, parseGraph, type Outputs } from './graph';
it('rejects cycles and unknown tools', () => {
  const [root] = template();
  expect(() => parseGraph([{ ...root, parent: 0 }])).toThrow();
  expect(() => parseGraph([{ parent: -1, step: { tool: 'bad' } }])).toThrow();
  expect(parseGraph(template(true))).toEqual(template(true));
});
it('preserves siblings while retrying a failed branch and invalidates descendants', async () => {
  const nodes = template(),
    outputs: Outputs = {},
    calls: number[] = [];
  const run = () =>
    execute(
      nodes,
      outputs,
      [0, 1, 2, 3],
      async (i) => {
        calls.push(i);
        if (i === 2 && calls.filter((n) => n === 2).length === 1) throw Error('failure');
        return new File(['x'], String(i));
      },
      () => {},
      new AbortController().signal,
    );
  expect((await run()).has(2)).toBe(true);
  expect(Object.keys(outputs)).toEqual(['0', '1', '3']);
  expect((await run()).size).toBe(0);
  expect(calls).toEqual([0, 1, 2, 3, 2]);
  expect(Object.keys(invalidate(nodes, outputs, 2))).toEqual(['0', '1', '3']);
  expect(invalidate(nodes, outputs, 0)).toEqual({});
});
