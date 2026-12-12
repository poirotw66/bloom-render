import { allowsDrafts } from './studioDrafts';
export const checkpointsDB = 'bloom-checkpoints';
type Slot = 'workshop' | 'flows' | 'id-batch';
let queue = Promise.resolve();
export function checkpoint<T>(key: Slot, value?: T | null): Promise<T | undefined> {
  const action = queue.then(
    () =>
      new Promise<T | undefined>((resolve, reject) => {
        const req = indexedDB.open(checkpointsDB, 1);
        req.onupgradeneeded = () => req.result.createObjectStore('jobs');
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const db = req.result;
          try {
            const tx = db.transaction('jobs', value === undefined ? 'readonly' : 'readwrite');
            const store = tx.objectStore('jobs');
            const result =
              value === undefined
                ? store.get(key)
                : value === null
                  ? store.delete(key)
                  : store.put(value, key);
            tx.oncomplete = () => resolve(value === undefined ? result.result : undefined);
            tx.onabort = () => reject(tx.error);
          } catch (error) {
            reject(error);
          } finally {
            db.close();
          }
        };
      }),
  );
  queue = action.then(
    () => {},
    () => {},
  );
  return action;
}
export function persistCheckpoint<T>(key: Slot, data: T | null) {
  if (data !== null && !allowsDrafts()) return;
  return checkpoint(key, data).catch(() => window.dispatchEvent(new Event('studio-draft-error')));
}
