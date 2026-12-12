// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { pruneHistoryLabels, setHistoryLabel, useHistoryLabels } from './historyLabels';

it('merges favorite and tag changes, then prunes only deleted works', () => {
  const { result } = renderHook(() => useHistoryLabels());
  act(() => {
    setHistoryLabel('a', { favorite: true });
    setHistoryLabel('a', { tags: 'night' });
    setHistoryLabel('b', { tags: 'dawn' });
  });
  expect(result.current.labels.get('a')).toEqual({ favorite: true, tags: 'night' });
  act(() => pruneHistoryLabels(['a']));
  expect(result.current.labels.has('a')).toBe(false);
  expect(result.current.labels.get('b')?.tags).toBe('dawn');
  expect(localStorage.getItem('bloom_history_labels_v1')).not.toContain('night');
  act(() => pruneHistoryLabels(['b']));
  expect(localStorage.getItem('bloom_history_labels_v1')).toBeNull();
});

it('keeps unsaved changes usable for the session and reports storage failures', () => {
  const { result } = renderHook(() => useHistoryLabels());
  const fail = vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
    throw new DOMException('full', 'QuotaExceededError');
  });
  try {
    act(() => setHistoryLabel('x', { favorite: true }));
    expect(result.current.failed).toBe(true);
    expect(result.current.labels.get('x')?.favorite).toBe(true);
  } finally {
    fail.mockRestore();
  }
  act(() => pruneHistoryLabels(['x']));
  expect(result.current.failed).toBe(false);
});
