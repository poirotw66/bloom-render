import type { StoredHistoryItem } from './historyDb';

async function digest(blob?: Blob) {
  if (!blob?.arrayBuffer || !globalThis.crypto?.subtle) return;
  try {
    const bytes = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
    return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    /* Optional ancestry must never prevent saving the result. */
  }
}

export async function prepareHistoryImages(row: StoredHistoryItem) {
  row.sourceDigest = await digest(row.sourceBlob);
  row.resultDigest = await digest(row.blob);
  if (typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap !== 'function') return;
  try {
    const image = await createImageBitmap(row.blob);
    try {
      const scale = 480 / Math.max(image.width, image.height);
      if (scale >= 1) return;
      const canvas = new OffscreenCanvas(
        Math.max(1, Math.round(image.width * scale)),
        Math.max(1, Math.round(image.height * scale)),
      );
      const context = canvas.getContext('2d');
      if (!context) return;
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      row.thumbnail = await canvas.convertToBlob({ type: 'image/webp', quality: 0.8 });
    } finally {
      image.close();
    }
  } catch {
    /* Legacy and unsupported formats fall back to the result. */
  }
}

type VersionRow = Pick<
  StoredHistoryItem,
  'id' | 'timestamp' | 'options' | 'sourceDigest' | 'resultDigest'
>;

/** Exact bytes link tool handoffs. An explicit parent takes precedence over matching identical outputs. */
export function historyVersions(rows: readonly VersionRow[]) {
  const outputs = new Map<string, string>();
  const parents = new Map<string, string>();
  const families = new Map<string, string[]>();
  const roots = new Map<string, string>();
  for (const row of [...rows].reverse().sort((a, b) => a.timestamp - b.timestamp)) {
    const explicit = row.options?.parentId;
    const parent =
      typeof explicit === 'string' && roots.has(explicit)
        ? explicit
        : row.sourceDigest && outputs.get(row.sourceDigest);
    if (parent) parents.set(row.id, parent);
    const root =
      (parent && roots.get(parent)) || (row.sourceDigest ? 'input:' + row.sourceDigest : row.id);
    roots.set(row.id, root);
    if (row.resultDigest) outputs.set(row.resultDigest, row.id);
    if (!families.has(root)) families.set(root, []);
    families.get(root)!.push(row.id);
  }
  return { parents, family: (id: string) => families.get(roots.get(id) ?? '') ?? [] };
}
