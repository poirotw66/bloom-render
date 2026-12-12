// @vitest-environment jsdom
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import HistoryPanel from './HistoryPanel';
import { downloadBatchWithZipFallback } from '../utils/downloadHelpers';

const items = Array.from({ length: 25 }, (_, index) => ({
  id: String(index),
  type: index === 24 ? 'restore' : 'portrait',
  options: { prompt: `Picture ${index}` },
  blob: new Blob([String(index)]),
}));
vi.mock('../utils/historyLabels', () => ({
  useHistoryLabels: () => ({ labels: new Map([['24', { tags: 'family' }]]) }),
}));
vi.mock('../hooks/useHistory', () => ({
  useHistory: () => ({ history: items }),
}));
vi.mock('../contexts/LanguageContext', () => ({
  useLanguage: () => ({ t: (key: string) => key }),
}));
vi.mock('../contexts/ThemeContext', () => ({ useTheme: () => ({ theme: 'bloom' }) }));
vi.mock('../utils/downloadHelpers', () => ({ downloadBatchWithZipFallback: vi.fn() }));
vi.mock('./HistoryStorageNotice', () => ({ default: () => null }));
vi.mock('./HistoryResultBrowser', () => ({ default: () => null }));
vi.mock('./HistoryResultCard', () => ({
  default: ({ item }: { item: { id: string } }) => <article>{item.id}</article>,
}));

describe('history panel', () => {
  it('bounds the initial cards while searching and exporting the entire filtered set', () => {
    render(
      <MemoryRouter>
        <HistoryPanel isOpen onClose={vi.fn()} />
      </MemoryRouter>,
    );
    expect(screen.getAllByRole('article')).toHaveLength(12);
    fireEvent.click(screen.getByText('history.batch_download'));
    expect(downloadBatchWithZipFallback).toHaveBeenCalledWith(
      expect.objectContaining({ sources: items.map((item) => item.blob) }),
    );
    fireEvent.click(screen.getByText('viral.show_more'));
    expect(screen.getAllByRole('article')).toHaveLength(24);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'family' } });
    expect(screen.getByRole('article').textContent).toBe('24');
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: '' } });
    expect(screen.getAllByRole('article')).toHaveLength(12);
    fireEvent.click(screen.getByText('history.type.restore'));
    expect(screen.getByRole('article').textContent).toBe('24');
  });
});
