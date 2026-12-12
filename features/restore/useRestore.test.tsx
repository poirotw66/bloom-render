/**
 * @license
 * SPDX-License-Identifier: MIT
 *
 * @vitest-environment jsdom
 */

import React from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { useRestore } from './useRestore';

vi.mock('../../services/geminiService', () => ({
  generateRestoredPhoto: vi.fn(async () => 'data:image/png;base64,restored'),
}));

vi.mock('../../services/localEnhance', () => ({
  upscale2x: vi.fn(async (url: string) => `${url}-up`),
}));

const addToHistory = vi.fn(async (..._args: unknown[]) => 'id');
vi.mock('../../hooks/useHistory', () => ({
  useHistory: () => ({ addToHistory }),
}));

vi.mock('../../hooks/useDemoSampleInput', () => ({
  useDemoSampleInput: () => undefined,
}));

vi.mock('../../hooks/useHistoryReplay', () => ({
  useHistoryReplay: () => undefined,
  fileFromSourceUrl: vi.fn(),
}));

vi.mock('../../contexts/LanguageContext', () => ({
  useLanguage: () => ({
    t: (k: string) => k,
  }),
}));

vi.mock('../../contexts/SettingsContext', () => ({
  useSettings: () => ({
    imageProvider: 'gemini',
    effectiveModel: 'gemini-test',
    toServiceSettings: () => ({ provider: 'gemini', apiKey: 'k', model: 'm' }),
  }),
}));

import { generateRestoredPhoto } from '../../services/geminiService';
import { upscale2x } from '../../services/localEnhance';

function wrapper({ children }: { children: React.ReactNode }) {
  return <MemoryRouter>{children}</MemoryRouter>;
}

describe('useRestore', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('restores with colorize and optional upscale', async () => {
    const { result } = renderHook(() => useRestore(), { wrapper });
    const file = new File([new Uint8Array([1])], 'old.png', { type: 'image/png' });

    act(() => {
      result.current.setFile(file);
      result.current.setColorize(true);
      result.current.setUpscaleAfter(true);
    });

    await act(async () => {
      await result.current.handleGenerate();
    });

    await waitFor(() => expect(result.current.result).toBe('data:image/png;base64,restored-up'));
    expect(generateRestoredPhoto).toHaveBeenCalledWith(
      file,
      expect.objectContaining({ colorize: true }),
    );
    expect(upscale2x).toHaveBeenCalled();
    expect(result.current.remixUrl).toContain('/r#');
  });

  it('keeps the restored photo on upscale failure and retries only the local step', async () => {
    vi.mocked(upscale2x).mockRejectedValueOnce(new Error('model unavailable'));
    const { result } = renderHook(() => useRestore(), { wrapper });
    act(() => {
      result.current.setFile(new File(['a'], 'old.png', { type: 'image/png' }));
      result.current.setUpscaleAfter(true);
    });
    await act(async () => result.current.handleGenerate());
    expect(result.current.error).toBe('restore.upscale_failed');
    expect(result.current.upscaled).toBe(false);
    expect(result.current.result).toBe('data:image/png;base64,restored');
    expect(addToHistory.mock.calls[0][2]).toMatchObject({
      upscaleAfter: false,
      upscaleRequested: true,
    });
    await act(async () => result.current.handleGenerate(true));
    expect(generateRestoredPhoto).toHaveBeenCalledOnce();
    expect(upscale2x).toHaveBeenCalledTimes(2);
    expect(result.current.upscaled).toBe(true);
    expect(result.current.error).toBeNull();
    expect(addToHistory.mock.calls[1][2]).toMatchObject({ upscaleAfter: true });
  });
  it('rejects duplicate starts and ignores a late provider result after cancellation', async () => {
    let finish!: (url: string) => void;
    vi.mocked(generateRestoredPhoto).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const { result } = renderHook(() => useRestore(), { wrapper });
    act(() => result.current.setFile(new File(['a'], 'old.png', { type: 'image/png' })));
    let pending!: Promise<void>;
    act(() => {
      pending = result.current.handleGenerate();
      void result.current.handleGenerate();
    });
    expect(generateRestoredPhoto).toHaveBeenCalledOnce();
    act(() => result.current.cancel());
    expect(result.current.loading).toBe(false);
    await act(async () => {
      finish('late');
      await pending;
    });
    expect(result.current.result).toBeNull();
    expect(addToHistory).not.toHaveBeenCalled();
  });
});
