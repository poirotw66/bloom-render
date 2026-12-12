import { materialTerms, normalizeMaterialText } from '../constants/materialSearch.mjs';

export type SearchRow = [id: string, text: string];
export type SearchRequest = { query: string; rows?: SearchRow[] };
export type SearchResult = { query: string; ids: string[] };

export function createMaterialSearchIndex(rows: SearchRow[]) {
  const index: SearchRow[] = rows.map(([id, text]) => [id, normalizeMaterialText(text)]);
  return (query: string): SearchResult => {
    const terms = materialTerms(query);
    const ids = index
      .filter(([, text]) => terms.every((term) => text.includes(term)))
      .map(([id]) => id);
    return { query, ids };
  };
}
