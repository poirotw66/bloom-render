// @vitest-environment jsdom
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import HistoryPage from './HistoryPage';
import { downloadHistoryArchive } from '../../utils/historyArchive';
import { downloadBatchWithZipFallback } from '../../utils/downloadHelpers';

const state = vi.hoisted(() => ({ history: [] as Array<Record<string, unknown>> }));
vi.mock('../../utils/historyArchive', () => ({ downloadHistoryArchive: vi.fn() }));
vi.mock('../../utils/downloadHelpers', () => ({ downloadBatchWithZipFallback: vi.fn() }));
vi.mock('../../hooks/useHistory', () => ({
  useHistory: () => ({ history: state.history, removeFromHistory: vi.fn(), clearHistory: vi.fn() }),
}));
vi.mock('../../contexts/LanguageContext', () => ({
  useLanguage: () => ({ language: 'en', t: (key: string) => key }),
}));
vi.mock('../../contexts/ThemeContext', () => ({ useTheme: () => ({ theme: 'night' }) }));
vi.mock('../../components/HistoryResultCard', () => ({ default: () => <article>Result</article> }));

beforeEach(() => {
  state.history = [
    {
      id: 'tryon-1',
      type: 'tryon',
      timestamp: 1,
      blob: new Blob(['a']),
      options: { style: 'editorial' },
    },
    {
      id: 'travel-1',
      type: 'travel',
      timestamp: 2,
      blob: new Blob(['b']),
      options: { sceneId: 'taipei' },
    },
  ];
  vi.mocked(downloadHistoryArchive).mockReset().mockResolvedValue(undefined);
  vi.mocked(downloadBatchWithZipFallback).mockReset().mockResolvedValue(undefined);
});
afterEach(cleanup);

describe('history empty states', () => {
  it('links to image generation before any history exists', () => {
    state.history = [];
    render(
      <MemoryRouter>
        <HistoryPage onImageSelected={vi.fn()} />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: 'history.create_first' }).getAttribute('href')).toBe(
      '/generate',
    );
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(screen.queryByText('history.filter_all')).toBeNull();
  });

  it('filters by model and inclusive local calendar day', () => {
    state.history[0].options = { model: 'studio-model' };
    state.history[0].timestamp = new Date(2026, 1, 10, 23, 59, 59).getTime();
    render(
      <MemoryRouter>
        <HistoryPage onImageSelected={vi.fn()} />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByText('Date, model and tags'));
    fireEvent.change(screen.getByLabelText('Model'), { target: { value: 'studio-model' } });
    expect(screen.getAllByRole('article')).toHaveLength(1);
    fireEvent.change(screen.getByLabelText('Through'), { target: { value: '2026-02-10' } });
    expect(screen.getAllByRole('article')).toHaveLength(1);
    fireEvent.change(screen.getByLabelText('Through'), { target: { value: '2026-02-09' } });
    expect(screen.queryByRole('article')).toBeNull();
  });
  it('restores all results when both the search and type filters are cleared', () => {
    render(
      <MemoryRouter>
        <HistoryPage onImageSelected={vi.fn()} />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'history.type.tryon' }));
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'missing' } });
    expect(screen.getByText('history.no_results')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'history.clear_filters' }));
    expect(screen.getByRole('searchbox')).toHaveProperty('value', '');
    expect(screen.getAllByRole('article')).toHaveLength(2);
  });
});

describe('history recipe export', () => {
  it('exports and downloads only selected visible records, pruning hidden selections', async () => {
    render(
      <MemoryRouter>
        <HistoryPage onImageSelected={vi.fn()} />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select result 2' }));
    fireEvent.click(screen.getByRole('button', { name: 'Export selected images and recipes' }));
    await waitFor(() => expect(downloadHistoryArchive).toHaveBeenCalledWith([state.history[1]]));
    fireEvent.click(screen.getByRole('button', { name: 'Download selected images' }));
    await waitFor(() =>
      expect(downloadBatchWithZipFallback).toHaveBeenCalledWith(
        expect.objectContaining({ sources: [state.history[1].blob] }),
      ),
    );
    fireEvent.click(screen.getByRole('button', { name: 'history.type.tryon' }));
    expect(screen.getByText('0 selected')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'history.filter_all' }));
    expect(screen.getByRole('checkbox', { name: 'Select result 2' })).toHaveProperty(
      'checked',
      false,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Select visible' }));
    expect(screen.getByText('2 selected')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Deselect all' }));
    expect(screen.getByText('0 selected')).toBeTruthy();
  });

  it('snapshots selected records and retains selection when an archive export fails', async () => {
    let reject!: (error: Error) => void;
    vi.mocked(downloadHistoryArchive).mockImplementationOnce(
      () =>
        new Promise((_resolve, fail) => {
          reject = fail;
        }),
    );
    render(
      <MemoryRouter>
        <HistoryPage onImageSelected={vi.fn()} />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select result 1' }));
    const selectedExport = screen.getByRole('button', {
      name: 'Export selected images and recipes',
    });
    fireEvent.click(selectedExport);
    fireEvent.click(selectedExport);
    await waitFor(() => expect(downloadHistoryArchive).toHaveBeenCalledTimes(1));
    expect(downloadHistoryArchive).toHaveBeenCalledWith([state.history[0]]);
    await act(async () => reject(new Error('Unavailable')));
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByText('1 selected')).toBeTruthy();
    fireEvent.click(selectedExport);
    await waitFor(() => expect(downloadHistoryArchive).toHaveBeenCalledTimes(2));
  });
  it('exports only the current filter and makes private inputs explicit', async () => {
    render(
      <MemoryRouter>
        <HistoryPage onImageSelected={vi.fn()} />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'history.type.tryon' }));
    expect(screen.getByText(/exports include original photos and reference images/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Export images and recipes' }));
    await waitFor(() => expect(downloadHistoryArchive).toHaveBeenCalledWith([state.history[0]]));
  });

  it('prevents repeated clicks during an export and allows retry after an error', async () => {
    let reject!: (error: Error) => void;
    vi.mocked(downloadHistoryArchive).mockImplementationOnce(
      () =>
        new Promise((_resolve, fail) => {
          reject = fail;
        }),
    );
    render(
      <MemoryRouter>
        <HistoryPage onImageSelected={vi.fn()} />
      </MemoryRouter>,
    );
    const button = screen.getByRole('button', { name: 'Export images and recipes' });
    fireEvent.click(button);
    fireEvent.click(button);
    await waitFor(() => expect(downloadHistoryArchive).toHaveBeenCalledTimes(1));
    expect((screen.getByRole('button', { name: 'Exporting…' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    await act(async () => reject(new Error('ZIP failed')));
    expect(screen.getByRole('alert').textContent).toBe('Export failed. Please try again.');
    fireEvent.click(screen.getByRole('button', { name: 'Export images and recipes' }));
    await waitFor(() => expect(downloadHistoryArchive).toHaveBeenCalledTimes(2));
  });
});
