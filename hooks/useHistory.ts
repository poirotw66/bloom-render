/**
 * @license
 * SPDX-License-Identifier: MIT
 *
 * Shared generation history and recoverable storage status.
 */

import { useCallback, useEffect, useSyncExternalStore } from 'react';
import {
  MAX_HISTORY_ITEMS,
  clearHistoryItems,
  countHistoryItems,
  dataUrlToBlob,
  deleteHistoryItems,
  generateHistoryId,
  getAllHistoryItems,
  getHistoryStorageErrorKind,
  migrateLegacyHistoryIfNeeded,
  putHistoryItem,
  sortHistoryItems,
  type HistoryEntry,
  insertHistoryItems,
  historySummary,
  type HistoryItem,
  type HistoryStorageErrorKind,
  type StoredHistoryItem,
} from '../utils/historyDb';
import { prepareHistoryImages } from '../utils/historyVersions';
import {
  pruneHistoryLabels,
  getHistoryLabels,
  patchHistoryLabels,
  type HistoryLabel,
} from '../utils/historyLabels';
import { logger } from '../utils/logger';
import { recordGenerationSuccess } from '../utils/generationSuccess';
import type { HistoryReference } from '../types/tryOnRecipe';

export type { HistoryItem };
export type HistoryStorageOperation = 'load' | 'save' | 'delete' | 'clear' | 'retention';
export interface HistoryStorageStatus {
  issue: { operation: HistoryStorageOperation; kind: HistoryStorageErrorKind } | null;
  pendingCount: number;
  isRetrying: boolean;
}

let history: HistoryEntry[] = [];
let initialized = false;
let snapshotRequested = false;
let readerPromise: Promise<void> | null = null;
let mutationQueue: Promise<void> = Promise.resolve();
let retryPromise: Promise<void> | null = null;
let storageStatus: HistoryStorageStatus = { issue: null, pendingCount: 0, isRetrying: false };
// Failed saves stay separate from persisted history and remain downloadable until retried.
const pendingWrites = new Map<string, StoredHistoryItem>();
const listeners = new Set<() => void>();

// Filtering and counting rows must not allocate object URLs for offscreen images.
const allocatedUrls = new WeakMap<
  HistoryItem,
  { result?: string; source?: string; thumbnail?: string }
>();

export function withUrl(item: StoredHistoryItem): HistoryItem {
  const urls: { result?: string; source?: string; thumbnail?: string } = {};
  const row: HistoryItem = {
    ...item,
    get url() {
      return (urls.result ??= URL.createObjectURL(item.blob));
    },
    get thumbnailUrl() {
      return item.thumbnail ? (urls.thumbnail ??= URL.createObjectURL(item.thumbnail)) : undefined;
    },
    get sourceUrl() {
      return item.sourceBlob ? (urls.source ??= URL.createObjectURL(item.sourceBlob)) : undefined;
    },
  };
  allocatedUrls.set(row, urls);
  return row;
}

export function revokeAll(items: HistoryEntry[]): void {
  for (const item of items) {
    if (!item.blob) continue;
    const urls = allocatedUrls.get(item);
    if (urls?.thumbnail) URL.revokeObjectURL(urls.thumbnail);
    if (urls?.result) URL.revokeObjectURL(urls.result);
    if (urls?.source) URL.revokeObjectURL(urls.source);
    allocatedUrls.delete(item);
  }
}

function notify(): void {
  for (const listener of listeners) listener();
}

function setHistory(next: HistoryEntry[]): void {
  history = next;
  notify();
}

function updateStorageStatus(update: Partial<HistoryStorageStatus> = {}): void {
  storageStatus = { ...storageStatus, ...update, pendingCount: pendingWrites.size };
  if ((storageStatus.pendingCount || storageStatus.issue) && typeof window !== 'undefined')
    window.dispatchEvent(new Event('studio-history-issue'));
  notify();
}

function reportFailure(operation: HistoryStorageOperation, error: unknown): void {
  logger.error(`History storage ${operation} failed:`, error);
  updateStorageStatus({ issue: { operation, kind: getHistoryStorageErrorKind(error) } });
}

// Runs inside the same queue as writes so opening the gallery mid-save always
// sees the committed image and never replaces an optimistic update.
async function loadSnapshot(): Promise<void> {
  await migrateLegacyHistoryIfNeeded();
  const loaded = (await getAllHistoryItems(true)).map((item) => (item.blob ? withUrl(item) : item));
  const previous = history;
  initialized = true;
  setHistory(loaded);
  revokeAll(previous);
  if (storageStatus.issue?.operation === 'load') updateStorageStatus({ issue: null });
}

async function ensureInitialized(): Promise<void> {
  snapshotRequested = true;
  if (initialized) return;
  try {
    await loadSnapshot();
  } catch (error) {
    reportFailure('load', error);
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot(): HistoryEntry[] {
  return history;
}

function getStorageSnapshot(): HistoryStorageStatus {
  return storageStatus;
}

/** Serialize optimistic updates, rollbacks and retries with storage writes. */
function enqueueMutation<T>(mutation: () => Promise<T>): Promise<T> {
  const next = mutationQueue.then(mutation);
  mutationQueue = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

async function trimHistory(): Promise<void> {
  try {
    // The lightweight index is only needed once retention can actually evict work.
    if (!initialized && (await countHistoryItems()) > MAX_HISTORY_ITEMS) {
      await loadSnapshot();
    }
    const labels = getHistoryLabels();
    let regular = 0;
    const keep: HistoryEntry[] = [];
    const overflow: HistoryEntry[] = [];
    for (const item of history) {
      const label = labels.get(item.id);
      // Trashed records are retained until explicit permanent deletion.
      const retain = label?.favorite || label?.trashedAt || ++regular <= MAX_HISTORY_ITEMS;
      (retain ? keep : overflow).push(item);
    }
    if (overflow.length > 0) {
      const ids = overflow.map((item) => item.id);
      await deleteHistoryItems(ids);
      pruneHistoryLabels(ids);
      setHistory(keep);
      revokeAll(overflow);
    }
    if (storageStatus.issue?.operation === 'retention') updateStorageStatus({ issue: null });
  } catch (error) {
    // A failed cleanup must not roll back a committed image or revoke usable URLs.
    reportFailure('retention', error);
  }
}

async function saveItem(stored: StoredHistoryItem, applyRetention = true): Promise<boolean> {
  if (snapshotRequested && !initialized) {
    pendingWrites.set(stored.id, stored);
    updateStorageStatus();
    return false;
  }
  const item = initialized ? withUrl(stored) : null;
  if (item) setHistory(sortHistoryItems([item, ...history]));
  try {
    if (!initialized) await migrateLegacyHistoryIfNeeded();
    await putHistoryItem(stored);
  } catch (error) {
    pendingWrites.set(stored.id, stored);
    if (item) {
      setHistory(history.filter((entry) => entry.id !== item.id));
      revokeAll([item]);
    }
    reportFailure('save', error);
    return false;
  }
  pendingWrites.delete(stored.id);
  updateStorageStatus({
    ...(pendingWrites.size === 0 && storageStatus.issue?.operation === 'save'
      ? { issue: null }
      : {}),
  });
  recordGenerationSuccess();
  if (applyRetention) await trimHistory();
  return true;
}

export async function addToHistory(
  type: string,
  result: string,
  options?: Record<string, unknown>,
  source?: Blob | File | string | null,
  references?: HistoryReference[],
): Promise<string> {
  if (options?.provider === 'demo' || options?.demo === true) {
    recordGenerationSuccess();
    return `demo-skip-${type}`;
  }
  let sourceBlob: Blob | undefined;
  if (typeof source === 'string') {
    try {
      sourceBlob = dataUrlToBlob(source);
    } catch {
      sourceBlob = undefined;
    }
  } else if (source) {
    sourceBlob = source;
  }
  const stored: StoredHistoryItem = {
    id: generateHistoryId(type),
    type,
    blob: dataUrlToBlob(result),
    timestamp: Date.now(),
    options,
    sourceBlob,
    ...(references ? { references } : {}),
  };
  return enqueueMutation(async () => {
    if (snapshotRequested) await ensureInitialized();
    await prepareHistoryImages(stored);
    await saveItem(stored);
    return stored.id;
  });
}

export function importHistory(items: StoredHistoryItem[], labels: [string, HistoryLabel][]) {
  return enqueueMutation(async () => {
    await ensureInitialized();
    if (!initialized) throw new Error('History unavailable');
    await insertHistoryItems(items);
    patchHistoryLabels(labels);
    setHistory(sortHistoryItems([...items.map(historySummary), ...history]));
  });
}

async function removeFromHistory(id: string | string[]): Promise<void> {
  const ids = new Set(Array.isArray(id) ? id : [id]);
  return enqueueMutation(async () => {
    await ensureInitialized();
    if (!initialized) return;
    const previous = history;
    const removed = previous.filter((item) => ids.has(item.id));
    setHistory(previous.filter((item) => !ids.has(item.id)));
    try {
      await deleteHistoryItems([...ids]);
      pruneHistoryLabels([...ids]);
      revokeAll(removed);
      if (storageStatus.issue?.operation === 'delete') updateStorageStatus({ issue: null });
    } catch (error) {
      setHistory(previous);
      reportFailure('delete', error);
    }
  });
}

async function clearHistory(): Promise<void> {
  return enqueueMutation(async () => {
    await ensureInitialized();
    if (!initialized) return;
    const previous = history;
    setHistory([]);
    try {
      await clearHistoryItems();
      pruneHistoryLabels(previous.map((item) => item.id));
      revokeAll(previous);
      if (storageStatus.issue?.operation === 'clear') updateStorageStatus({ issue: null });
    } catch (error) {
      setHistory(previous);
      reportFailure('clear', error);
    }
  });
}

/** Reconnect and retry unsaved images; never repeat an AI request or destructive UI action. */
function retryHistoryStorage(): Promise<void> {
  if (retryPromise) return retryPromise;
  updateStorageStatus({ isRetrying: true });
  retryPromise = enqueueMutation(async () => {
    const retryRetention = storageStatus.issue?.operation === 'retention';
    // Reconcile committed rows first, including ambiguous failures and another tab's writes.
    try {
      await loadSnapshot();
      updateStorageStatus({ issue: null });
      const recoveringImages = pendingWrites.size > 0;
      for (const stored of pendingWrites.values()) {
        // Writing the same key is idempotent if a previous commit was uncertain.
        const existing = history.find((item) => item.id === stored.id);
        if (existing) {
          pendingWrites.delete(stored.id);
          updateStorageStatus();
        } else if (!(await saveItem(stored, false))) {
          break;
        }
      }
      // An older recovered image must not be evicted by its own save. When
      // recovering pending images, defer retention until the next new generation.
      if (!recoveringImages && retryRetention) await trimHistory();
    } catch (error) {
      reportFailure('load', error);
    }
  }).finally(() => {
    retryPromise = null;
    updateStorageStatus({ isRetrying: false });
  });
  return retryPromise;
}

/** Read pending blobs at click time; they are not persisted history rows. */
export function getPendingHistoryItems(): StoredHistoryItem[] {
  return [...pendingWrites.values()];
}

/** Status subscription does not load history or its image blobs on the upload homepage. */
export function useHistoryStorageStatus() {
  const status = useSyncExternalStore(subscribe, getStorageSnapshot, getStorageSnapshot);
  return { ...status, retryHistoryStorage };
}

const emptyHistory: HistoryItem[] = [];
const getEmptySnapshot = () => emptyHistory;
const skipSubscription = () => () => undefined;

/** Generation-only tools never load or subscribe to the gallery. */
export function useHistory({ writeOnly = false }: { writeOnly?: boolean } = {}) {
  useEffect(() => {
    // Concurrent readers (including StrictMode remounts) share one attempt;
    // otherwise a second queued read could silently mask a temporary failure.
    if (!writeOnly && !initialized && !readerPromise) {
      readerPromise = enqueueMutation(ensureInitialized).finally(() => {
        readerPromise = null;
      });
    }
  }, [writeOnly]);
  const snapshot = writeOnly ? getEmptySnapshot : getSnapshot;
  const historyState = useSyncExternalStore(
    writeOnly ? skipSubscription : subscribe,
    snapshot,
    snapshot,
  );
  const getHistoryByType = useCallback(
    (type: string) => historyState.filter((item) => item.type === type),
    [historyState],
  );
  return {
    history: historyState,
    initialized: !writeOnly && initialized,
    addToHistory,
    removeFromHistory,
    clearHistory,
    getHistoryByType,
  };
}
