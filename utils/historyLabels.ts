import { useSyncExternalStore } from 'react';

export type HistoryLabel = {
  favorite: boolean;
  tags: string;
  name?: string;
  collection?: string;
  trashedAt?: number;
};
const key = 'bloom_history_labels_v1';

export function normalizeLabel(value: unknown): HistoryLabel {
  const row = (value ?? {}) as Partial<HistoryLabel>;
  return {
    favorite: row.favorite === true,
    tags: typeof row.tags === 'string' ? row.tags.slice(0, 120) : '',
    ...(typeof row.name === 'string' && row.name ? { name: row.name.slice(0, 100) } : {}),
    ...(typeof row.collection === 'string' && row.collection
      ? { collection: row.collection.slice(0, 60) }
      : {}),
    ...(typeof row.trashedAt === 'number' && row.trashedAt > 0 ? { trashedAt: row.trashedAt } : {}),
  };
}
function read() {
  const labels = new Map<string, HistoryLabel>();
  try {
    const rows: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    if (Array.isArray(rows))
      for (const row of rows) {
        if (Array.isArray(row) && typeof row[0] === 'string' && typeof row[1]?.tags === 'string')
          labels.set(row[0], normalizeLabel(row[1]));
      }
  } catch {
    /* Storage is optional. */
  }
  return labels;
}
let snapshot = { labels: read(), failed: false };
const listeners = new Set<() => void>();
if (typeof window !== 'undefined')
  window.addEventListener('storage', (event) => {
    if ((event.key === key || event.key === null) && !snapshot.failed) {
      snapshot = { labels: read(), failed: false };
      listeners.forEach((fn) => fn());
    }
  });
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
function save(labels: Map<string, HistoryLabel>) {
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
export function patchHistoryLabels(patches: [string, Partial<HistoryLabel>][]) {
  const labels = new Map(snapshot.labels);
  for (const [id, patch] of patches) {
    const next = normalizeLabel({ ...labels.get(id), ...patch });
    if (next.favorite || next.tags || next.name || next.collection || next.trashedAt)
      labels.set(id, next);
    else labels.delete(id);
  }
  save(labels);
}
export function setHistoryLabel(id: string, patch: Partial<HistoryLabel>) {
  patchHistoryLabels([[id, patch]]);
}
export function pruneHistoryLabels(ids: string[]) {
  const labels = new Map(snapshot.labels);
  ids.forEach((id) => labels.delete(id));
  if (labels.size !== snapshot.labels.size) save(labels);
}
export function getHistoryLabels() {
  return snapshot.labels;
}
export function useHistoryLabels() {
  return useSyncExternalStore(subscribe, () => snapshot);
}
