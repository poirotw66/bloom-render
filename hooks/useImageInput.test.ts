// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, it, expect, vi } from 'vitest';
import { validateImageUploadMessage } from '../utils/imageValidation';
import { useImageBatchInput, useImageInput } from './useImageInput';

vi.mock('../contexts/LanguageContext', () => ({
  useLanguage: () => ({ t: (key: string) => key }),
}));
vi.mock('../utils/imageValidation', () => ({ validateImageUploadMessage: vi.fn() }));

const check = vi.mocked(validateImageUploadMessage);
const a = new File(['a'], 'a.png', { type: 'image/png' });
const b = new File(['b'], 'b.png', { type: 'image/png' });

function holdFirst() {
  let finish!: (value: string | null) => void;
  check.mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  return finish;
}
beforeEach(() => check.mockReset().mockResolvedValue(null));

describe('upload validation ownership', () => {
  it('drops stale errors when the user has already picked another image', async () => {
    const finish = holdFirst();
    const accept = vi.fn(),
      error = vi.fn();
    const { result } = renderHook(() => useImageInput(accept, error));
    let pending!: Promise<void>;
    act(() => {
      pending = result.current.select(a);
    });
    expect(result.current.validating).toBe(true);
    await act(() => result.current.select(b));
    await act(async () => {
      finish('corrupt');
      await pending;
    });
    expect(accept).toHaveBeenCalledExactlyOnceWith(b);
    expect(error).toHaveBeenCalledExactlyOnceWith(null);
    expect(result.current.validating).toBe(false);
  });
  it('keeps separate drops ordered and rejects an invalid group atomically', async () => {
    const finish = holdFirst();
    const accept = vi.fn(),
      error = vi.fn();
    const { result } = renderHook(() => useImageBatchInput(error, 'group'));
    await act(async () => {
      result.current.add([a], accept);
      result.current.add([b], accept);
    });
    expect(accept).not.toHaveBeenCalled();
    await act(async () => finish(null));
    expect(accept.mock.calls).toEqual([[[a]], [[b]]]);
    check.mockResolvedValueOnce(null).mockResolvedValueOnce('invalid');
    await act(async () => result.current.add([a, b], accept));
    expect(accept).toHaveBeenCalledTimes(2);
    expect(error).toHaveBeenLastCalledWith('invalid');
    expect(result.current.validating).toBe(false);
  });
  it('does not append photos selected in a previous mode', async () => {
    const finish = holdFirst(),
      accept = vi.fn();
    const { result, rerender } = renderHook((mode: string) => useImageBatchInput(vi.fn(), mode), {
      initialProps: 'group',
    });
    await act(async () => result.current.add([a], accept));
    rerender('couple');
    await act(async () => result.current.add([b], accept));
    await act(async () => finish(null));
    expect(accept).toHaveBeenCalledExactlyOnceWith([b]);
    expect(result.current.validating).toBe(false);
  });
});
