// @vitest-environment jsdom
/**
 * @license
 * SPDX-License-Identifier: MIT
 *
 * Mock-provider coverage for useCoupleGroup via runImageGeneration.
 */

import { describe, expect, it, vi, beforeEach } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { SettingsProvider } from '../../contexts/SettingsContext';
import { LanguageProvider } from '../../contexts/LanguageContext';
import { useCoupleGroup } from './useCoupleGroup';

const addToHistory = vi.fn().mockResolvedValue('history-id');

vi.mock('../../utils/imageValidation', () => ({
  validateImageUploadMessage: async (file: File) =>
    file.type.startsWith('image/') ? null : 'validation.error_not_image',
}));

vi.mock('../../hooks/useHistory', () => ({
  useHistory: () => ({
    history: [],
    addToHistory,
    removeFromHistory: vi.fn(),
    clearHistory: vi.fn(),
    getHistoryByType: vi.fn(() => []),
  }),
}));

const runImageGeneration = vi.fn();

vi.mock('../../services/gemini/runImageGeneration', () => ({
  runImageGeneration: (...args: unknown[]) => runImageGeneration(...args),
}));

function wrapper({ children }: { children: ReactNode }) {
  return (
    <MemoryRouter>
      <SettingsProvider>
        <LanguageProvider>{children}</LanguageProvider>
      </SettingsProvider>
    </MemoryRouter>
  );
}

function samplePhoto(name: string): File {
  return new File(['fake-bytes'], name, { type: 'image/png' });
}

beforeEach(() => {
  runImageGeneration.mockReset();
  addToHistory.mockClear();
});

describe('useCoupleGroup handleGenerate', () => {
  it('stores a successful couple result and writes history', async () => {
    runImageGeneration.mockResolvedValue('data:image/png;base64,couple');
    const { result } = renderHook(() => useCoupleGroup(), { wrapper });

    await act(async () => {
      result.current.handleDrop({
        preventDefault: () => undefined,
        dataTransfer: { files: [samplePhoto('a.png'), samplePhoto('b.png')] },
      } as unknown as React.DragEvent);
    });

    await act(async () => {
      await result.current.handleGenerate();
    });

    await waitFor(() => {
      expect(result.current.result).toBe('data:image/png;base64,couple');
    });
    expect(runImageGeneration).toHaveBeenCalledTimes(1);
    expect(addToHistory).toHaveBeenCalledWith(
      'couple',
      'data:image/png;base64,couple',
      expect.objectContaining({ style: expect.any(String) }),
      expect.any(File),
    );
  });

  it('surfaces the first rejection reason when the whole batch fails', async () => {
    runImageGeneration.mockRejectedValue(new Error('error.api_key_missing'));
    const { result } = renderHook(() => useCoupleGroup(), { wrapper });

    await act(async () => {
      result.current.handleDrop({
        preventDefault: () => undefined,
        dataTransfer: { files: [samplePhoto('a.png'), samplePhoto('b.png')] },
      } as unknown as React.DragEvent);
    });

    await act(async () => {
      await result.current.handleGenerate();
    });

    await waitFor(() => {
      expect(result.current.error).toBe('API key not found. Please check your settings.');
    });
    expect(result.current.error).not.toBe('All generations failed. Please try again.');
  });
  it('passes cancellation to the provider and ignores its late result', async () => {
    let finish!: (url: string) => void;
    runImageGeneration.mockImplementation(() => new Promise((resolve) => (finish = resolve)));
    const { result } = renderHook(() => useCoupleGroup(), { wrapper });
    await act(async () =>
      result.current.handleDrop({
        preventDefault() {},
        dataTransfer: { files: [samplePhoto('a.png'), samplePhoto('b.png')] },
      } as unknown as React.DragEvent),
    );
    let pending!: Promise<void>;
    await act(async () => {
      pending = result.current.handleGenerate();
      await Promise.resolve();
    });
    const signal = runImageGeneration.mock.calls[0][0].settings.abortSignal;
    expect(signal).toBeInstanceOf(AbortSignal);
    act(() => result.current.cancelGeneration());
    expect(signal.aborted).toBe(true);
    await act(async () => {
      finish('late-image');
      await pending;
    });
    expect(result.current.result).toBeNull();
    expect(addToHistory).not.toHaveBeenCalled();
  });
});

function fileSelection(files: File[]): React.ChangeEvent<HTMLInputElement> {
  return { target: { files, value: 'selected' } } as unknown as React.ChangeEvent<HTMLInputElement>;
}
function fileDrop(files: File[]): React.DragEvent {
  return { preventDefault() {}, dataTransfer: { files } } as unknown as React.DragEvent;
}

describe('incremental couple and group uploads', () => {
  it.each(['couple', 'group'] as const)(
    'appends chooser and dropped photos in %s mode without replacing earlier photos',
    async (mode) => {
      const { result } = renderHook(useCoupleGroup, { wrapper });
      if (mode === 'group') act(() => result.current.setMode('group'));
      const first = samplePhoto('first.png');
      const second = samplePhoto('second.png');
      const third = samplePhoto('third.png');
      await act(async () => result.current.handleFileChange(fileSelection([first])));
      await act(async () => result.current.handleFileChange(fileSelection([second])));
      expect(result.current.files).toEqual([first, second]);
      if (mode === 'group') {
        await act(async () => result.current.handleDrop(fileDrop([third])));
        expect(result.current.files).toEqual([first, second, third]);
      }
    },
  );

  it.each(['couple', 'group'] as const)(
    'keeps the first photos and caps additions at the %s capacity',
    async (mode) => {
      const { result } = renderHook(useCoupleGroup, { wrapper });
      if (mode === 'group') act(() => result.current.setMode('group'));
      const limit = mode === 'couple' ? 2 : 6;
      const initial = Array.from({ length: limit - 1 }, (_, index) => samplePhoto(`${index}.png`));
      const additions = [samplePhoto('next.png'), samplePhoto('excess.png')];
      await act(async () => result.current.handleDrop(fileDrop(initial)));
      await act(async () => result.current.handleFileChange(fileSelection(additions)));
      expect(result.current.files).toEqual([...initial, additions[0]]);
      await act(async () => result.current.handleDrop(fileDrop([samplePhoto('ignored.png')])));
      expect(result.current.files).toEqual([...initial, additions[0]]);
      await act(async () => result.current.handleFileChange(fileSelection([])));
      expect(result.current.files).toEqual([...initial, additions[0]]);
    },
  );

  it('appends a second dropped couple photo instead of replacing the first', async () => {
    const { result } = renderHook(useCoupleGroup, { wrapper });
    const first = samplePhoto('first.png');
    const second = samplePhoto('second.png');
    await act(async () => result.current.handleDrop(fileDrop([first])));
    await act(async () => result.current.handleDrop(fileDrop([second])));
    expect(result.current.files).toEqual([first, second]);
  });

  it('retains the current selection for cancelled, invalid or excessive additions', async () => {
    const { result } = renderHook(useCoupleGroup, { wrapper });
    const first = samplePhoto('first.png');
    await act(async () => result.current.handleFileChange(fileSelection([first])));
    await act(async () => result.current.handleFileChange(fileSelection([])));
    await act(async () =>
      result.current.handleFileChange(
        fileSelection([new File(['text'], 'note.txt', { type: 'text/plain' })]),
      ),
    );
    expect(result.current.files).toEqual([first]);
    await act(async () =>
      result.current.handleFileChange(
        fileSelection([samplePhoto('a.png'), samplePhoto('b.png'), samplePhoto('c.png')]),
      ),
    );
    expect(result.current.files).toEqual([first]);
    expect(result.current.error).toBeTruthy();
  });

  it('ignores chooser and drop changes while generation is in flight', async () => {
    let finish!: (url: string) => void;
    runImageGeneration.mockImplementation(
      () =>
        new Promise<string>((resolve) => {
          finish = resolve;
        }),
    );
    const { result } = renderHook(useCoupleGroup, { wrapper });
    act(() => result.current.setMode('group'));
    const initial = [samplePhoto('a.png'), samplePhoto('b.png'), samplePhoto('c.png')];
    await act(async () => result.current.handleFileChange(fileSelection(initial)));
    let pending!: Promise<void>;
    await act(async () => {
      pending = result.current.handleGenerate();
      await Promise.resolve();
    });
    expect(result.current.loading).toBe(true);
    await act(async () =>
      result.current.handleFileChange(fileSelection([samplePhoto('replacement.png')])),
    );
    await act(async () => result.current.handleDrop(fileDrop([samplePhoto('drop.png')])));
    expect(result.current.files).toEqual(initial);
    await act(async () => {
      finish('data:image/png;base64,result');
      await pending;
    });
    expect(result.current.result).toBe('data:image/png;base64,result');
    await act(async () => result.current.handleFileChange(fileSelection([])));
    expect(result.current.result).toBe('data:image/png;base64,result');
  });
});
