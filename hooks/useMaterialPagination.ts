import { useState } from 'react';

export const MATERIAL_PAGE_SIZE = 24;

export function useMaterialPagination(total: number, filterKey: string, initialPage = 1) {
  const [state, setState] = useState({ key: filterKey, page: initialPage });
  const pages = Math.max(1, Math.ceil(total / MATERIAL_PAGE_SIZE));
  const page = state.key === filterKey ? Math.min(state.page, pages) : 1;
  if (state.key !== filterKey || state.page !== page) setState({ key: filterKey, page });
  return {
    page,
    pages,
    start: (page - 1) * MATERIAL_PAGE_SIZE,
    end: Math.min(page * MATERIAL_PAGE_SIZE, total),
    setPage: (next: number) =>
      setState({ key: filterKey, page: Math.max(1, Math.min(next, pages)) }),
  };
}
