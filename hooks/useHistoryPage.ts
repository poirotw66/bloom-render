import { useEffect, useMemo, useRef, useState } from 'react';
import { loadHistoryImages, type HistoryEntry, type HistoryItem } from '../utils/historyDb';
import { revokeAll, withUrl } from './useHistory';

/** Load only newly visible records. Editing a name or tag should not re-read an entire page. */
export function useHistoryPage(rows: HistoryEntry[], limit: number) {
  const page = useMemo(() => rows.slice(0, limit), [rows, limit]);
  const cache = useRef(new Map<string, HistoryItem>());
  const [loaded, setLoaded] = useState(new Map<string, HistoryItem>());
  const [error, setError] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(
    () => () => {
      if (cache.current.size) revokeAll([...cache.current.values()]);
      cache.current.clear();
    },
    [],
  );
  useEffect(() => {
    setError(false);
    let removed = false;
    const visible = new Set(page.map((row) => row.id));
    for (const [id, item] of cache.current) {
      if (!visible.has(id)) {
        revokeAll([item]);
        cache.current.delete(id);
        removed = true;
      }
    }
    const missing = page.filter((row) => !row.blob && !cache.current.has(row.id));
    if (!missing.length) {
      if (removed) setLoaded(new Map(cache.current));
      return;
    }
    let cancelled = false;
    void loadHistoryImages(missing).then(
      (items) => {
        if (cancelled) return;
        for (const item of items) cache.current.set(item.id, withUrl(item));
        setLoaded(new Map(cache.current));
      },
      () => {
        if (!cancelled) setError(true);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [page, attempt]);
  const images = page.flatMap((row) => (row.blob ? row : (loaded.get(row.id) ?? [])));
  const entries = useMemo(() => rows.map((row) => loaded.get(row.id) ?? row), [rows, loaded]);
  return { images, entries, error, retry: () => retry((n) => n + 1) };
}
