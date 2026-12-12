import { listDrafts, saveDraft, type Draft } from '../../utils/studioDrafts';
import { loadTryOnDraft } from '../../utils/tryOnDraftDb';
import {
  listCharacters,
  saveCharacter,
  views,
  type CharacterProfile,
} from '../../utils/characterProfiles';
import { routeForHistoryType } from '../../utils/historyReplay';
import { getAllHistoryItems } from '../../utils/historyDb';
import { buildHistoryArchive, readHistoryArchive } from '../../utils/historyArchive';
import { importHistory } from '../../hooks/useHistory';

const encoder = new TextEncoder();
const magic = encoder.encode('BLM1');
export const maxSize = 256 * 1024 * 1024;
const check: (v: unknown) => asserts v = (v) => {
  if (!v) throw Error('Invalid or oversized backup');
};
async function key(pass: string, salt: Uint8Array<ArrayBuffer>) {
  check(pass.length >= 12);
  const material = await crypto.subtle.importKey('raw', encoder.encode(pass), 'PBKDF2', false, [
    'deriveKey',
  ]);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 600000, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}
export async function seal(plain: Blob, pass: string) {
  check(plain.size + 48 <= maxSize);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: magic },
    await key(pass, salt),
    await plain.arrayBuffer(),
  );
  return new Blob([magic, salt, iv, cipher], { type: 'application/octet-stream' });
}
export async function unseal(file: Blob, pass: string) {
  check(file.size <= maxSize && file.size >= 48);
  const data = new Uint8Array(await file.arrayBuffer());
  check(magic.every((byte, i) => byte === data[i]));
  return new Blob([
    await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: data.slice(20, 32), additionalData: magic },
      await key(pass, data.slice(4, 20)),
      data.subarray(32),
    ),
  ]);
}
export async function draftsForBackup() {
  const [drafts, tryon] = await Promise.all([listDrafts(), loadTryOnDraft()]);
  if (tryon && (tryon.person || tryon.references.length)) {
    const { person, recipe, references } = tryon;
    drafts.push({
      id: 'tryon',
      type: 'tryon',
      updated: tryon.updated ?? 0,
      files: person ? [new File([person.blob], person.name, { type: person.blob.type })] : [],
      options: { recipe },
      references,
    });
  }
  return drafts;
}
export async function snapshot(includeHistory: boolean) {
  const drafts = await draftsForBackup(),
    profiles = await listCharacters();
  const history = includeHistory ? await getAllHistoryItems() : [];
  if (!history.length && !drafts.length && !profiles.length) throw Error('empty');
  check(
    history.reduce(
      (n, v) =>
        n +
        v.blob.size +
        (v.sourceBlob?.size ?? 0) +
        (v.references ?? []).reduce((a, b) => a + b.blob.size, 0),
      0,
    ) < maxSize,
  );
  const archive = history.length ? await buildHistoryArchive(history, new Date(0)) : undefined;
  const blobs: Blob[] = [];
  const json = JSON.stringify({ version: 1, drafts, profiles, archive }, (_, v) => {
    if (!(v instanceof Blob)) return v;
    blobs.push(v);
    return {
      bloomImage: true,
      size: v.size,
      mime: v.type,
      name: v instanceof File ? v.name : null,
    };
  });
  const metadata = encoder.encode(json);
  check(metadata.length <= 8 * 1024 * 1024);
  const header = new DataView(new ArrayBuffer(4));
  header.setUint32(0, metadata.length);
  const file = new Blob([header.buffer, metadata, ...blobs]);
  check(file.size + 48 <= maxSize);
  await parseSnapshot(file);
  return file;
}
export async function parseSnapshot(data: Blob) {
  check(data.size >= 4 && data.size <= maxSize);
  const size = new DataView(await data.slice(0, 4).arrayBuffer()).getUint32(0);
  check(size <= 8 * 1024 * 1024 && size <= data.size - 4);
  let start = size + 4;
  const parsed = JSON.parse(await data.slice(4, start).text(), (k, v) => {
    check(!['__proto__', 'prototype', 'constructor'].includes(k));
    if (v?.bloomImage !== true) return v;
    check(Number.isSafeInteger(v.size) && v.size > 0 && v.size <= data.size - start);
    check(
      typeof v.mime === 'string' &&
        (/^(image\/[a-zA-Z0-9+.\-]+|application\/zip)$/.test(v.mime) || v.mime === ''),
    );
    const b = data.slice(start, start + v.size, v.mime);
    start += v.size;
    return v.name === null ? b : new File([b], String(v.name).slice(0, 256), { type: b.type });
  }) as { version: number; profiles: CharacterProfile[]; drafts: Draft[]; archive?: Blob };
  check(
    start === data.size &&
      parsed.version === 1 &&
      Array.isArray(parsed.drafts) &&
      Array.isArray(parsed.profiles),
  );
  for (const d of parsed.drafts) {
    check(
      routeForHistoryType(d.type) !== '/' &&
        Array.isArray(d.files) &&
        d.files.length <= 12 &&
        d.files.every((f) => f instanceof File) &&
        d.options &&
        typeof d.options === 'object' &&
        Number.isSafeInteger(d.updated),
    );
    check(
      !d.references ||
        (Array.isArray(d.references) && d.references.every((r) => r.blob instanceof Blob)),
    );
    if ('quantity' in d.options)
      check(
        Number.isInteger(d.options.quantity) &&
          Number(d.options.quantity) > 0 &&
          Number(d.options.quantity) <= 12,
      );
    if ('numberOfImages' in d.options)
      check([1, 2, 3, 4].includes(Number(d.options.numberOfImages)));
  }
  for (const p of parsed.profiles)
    check(
      typeof p.name === 'string' &&
        typeof p.description === 'string' &&
        p.photos &&
        Object.entries(p.photos).every(
          ([k, v]) =>
            views.includes(k as (typeof views)[number]) &&
            v instanceof File &&
            /^image\/(png|jpeg|webp)$/.test(v.type),
        ),
    );
  return parsed;
}
export async function restore(data: Blob) {
  const { profiles, drafts, archive } = await parseSnapshot(data);
  const gallery = archive ? await readHistoryArchive(archive) : undefined;
  if (gallery) await importHistory(gallery.items, gallery.labels);
  for (const p of profiles) await saveCharacter({ ...p, id: crypto.randomUUID() });
  for (const d of drafts)
    await saveDraft({
      ...d,
      id: crypto.randomUUID(),
      name: String(d.name || d.files[0]?.name || d.type) + ' (copy)',
    });
  return drafts.length + profiles.length + (gallery?.items.length ?? 0);
}
export async function wipe() {
  const names = [
    'bloomrender',
    'bloomrender-characters',
    'bloomrender-tryon-draft',
    'bloom-studio-drafts',
    'bloom-checkpoints',
  ];
  await Promise.all(
    names.map(
      (name) =>
        new Promise<void>((resolve, reject) => {
          const req = indexedDB.deleteDatabase(name);
          req.onsuccess = () => resolve();
          req.onerror = req.onblocked = () => reject(Error('blocked'));
        }),
    ),
  );
  for (const storage of [localStorage, sessionStorage]) {
    for (const k of Object.keys(storage))
      if (/^(bloom[._:-]|bloomrender[._:-]|pixshop[._:-])/i.test(k)) storage.removeItem(k);
  }
}
