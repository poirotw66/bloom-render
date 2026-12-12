import { useSyncExternalStore } from 'react';

type Label = { favorite: boolean; tags: string };
const key = 'bloom_history_labels_v1';
function read() {
  const labels = new Map<string, Label>();
  try {
    const rows: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    if (Array.isArray(rows))
      for (const row of rows) {
        if (Array.isArray(row) && typeof row[0] === 'string' && typeof row[1]?.tags === 'string')
          labels.set(row[0], {
            favorite: row[1].favorite === true,
            tags: row[1].tags.slice(0, 120),
          });
      }
  } catch {
    /* Storage is optional. */
  }
  return labels;
}
let snapshot = { labels: read(), failed: false };
const listeners = new Set<() => void>();
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
function save(labels: Map<string, Label>) {
  let failed = false;
  try {
    if (labels.size) localStorage.setItem(key, JSON.stringify([...labels]));
    else localStorage.removeItem(key);
  } catch {
    failed = true;
  }
  snapshot = { labels, failed };
  listeners.forEach((fn) => fn());
}
export function setHistoryLabel(id: string, patch: Partial<Label>) {
  const labels = new Map(snapshot.labels);
  const next = { favorite: false, tags: '', ...labels.get(id), ...patch };
  if (next.favorite || next.tags) labels.set(id, next);
  else labels.delete(id);
  save(labels);
}
export function pruneHistoryLabels(ids: string[]) {
  const labels = new Map(snapshot.labels);
  ids.forEach((id) => labels.delete(id));
  if (labels.size !== snapshot.labels.size) save(labels);
}
export function useHistoryLabels() {
  return useSyncExternalStore(subscribe, () => snapshot);
}
