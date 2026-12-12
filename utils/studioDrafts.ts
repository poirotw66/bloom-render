import type { HistoryReference } from '../types/tryOnRecipe';
export interface Draft {
  id: string;
  type: string;
  name?: string;
  updated: number;
  options: Record<string, unknown>;
  files: File[];
  references?: HistoryReference[];
}
export const privacyKey = 'bloom.noStudioDrafts';
export function allowsDrafts() {
  try {
    return localStorage.getItem(privacyKey) !== '1';
  } catch {
    return false;
  }
}
let queue = Promise.resolve();
function run(action: (store: IDBObjectStore) => IDBRequest) {
  const task = queue.then(
    () =>
      new Promise<Draft[]>((resolve, reject) => {
        const req = indexedDB.open('bloom-studio-drafts', 1);
        req.onupgradeneeded = () => req.result.createObjectStore('items', { keyPath: 'id' });
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const db = req.result;
          try {
            const tx = db.transaction('items', 'readwrite');
            const result = action(tx.objectStore('items'));
            tx.oncomplete = () => resolve(result.result);
            tx.onabort = () => reject(tx.error);
          } catch (e) {
            reject(e);
          } finally {
            db.close();
          }
        };
      }),
  );
  queue = task.then(
    () => {},
    () => {},
  );
  return task;
}
export const listDrafts = () => run((store) => store.getAll());
export const saveDraft = (draft: Draft) => run((store) => store.put(draft)).then(() => undefined);
export const removeDraft = (id: string) => run((store) => store.delete(id)).then(() => undefined);
