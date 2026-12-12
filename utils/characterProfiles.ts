import { validateImage } from './imageValidation';

export const views = ['front', 'left', 'right', 'half', 'full'] as const;
export type View = (typeof views)[number];
export interface CharacterProfile {
  id: string;
  name: string;
  description: string;
  photos: Partial<Record<View, File>>;
}

function access<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    const req = indexedDB.open('bloomrender-characters', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('profiles', { keyPath: 'id' });
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      try {
        const tx = db.transaction('profiles', mode);
        const operation = action(tx.objectStore('profiles'));
        tx.oncomplete = () => resolve(operation.result);
        tx.onabort = () => reject(tx.error);
      } catch (error) {
        reject(error);
      } finally {
        db.close();
      }
    };
  });
}
export const listCharacters = () =>
  access<CharacterProfile[]>('readonly', (store) => store.getAll());
export const saveCharacter = (profile: CharacterProfile) =>
  access('readwrite', (store) => store.put(profile));
export const deleteCharacter = (id: string) => access('readwrite', (store) => store.delete(id));

export const photoType = /^image\/(png|jpeg|webp)$/;
export const newProfile = (): CharacterProfile => ({
  id: '',
  name: '',
  description: '',
  photos: {},
});

export async function exportCharacter(profile: CharacterProfile) {
  const photos: Partial<Record<View, string>> = {};
  for (const view of views) {
    const file = profile.photos[view];
    if (file)
      photos[view] = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
      });
  }
  return new Blob(
    [JSON.stringify({ version: 1, name: profile.name, description: profile.description, photos })],
    { type: 'application/json' },
  );
}

// Never resolve external URLs or let an imported ID overwrite a local profile.
export async function importCharacter(file: File): Promise<CharacterProfile> {
  if (file.size > 80 * 1024 * 1024) throw new Error('Invalid file size');
  const data = JSON.parse(await file.text());
  if (
    data?.version !== 1 ||
    typeof data.name !== 'string' ||
    !data.name.trim() ||
    data.name.length > 80 ||
    typeof data.description !== 'string' ||
    data.description.length > 1000
  )
    throw new Error('Invalid profile');
  const profile = {
    ...newProfile(),
    name: data.name as string,
    description: data.description as string,
  };
  for (const view of views) {
    const value = data.photos?.[view];
    if (value === undefined) continue;
    if (typeof value !== 'string') throw new Error('Invalid photo');
    const match = /^data:(image\/(png|jpeg|webp));base64,/.exec(value);
    if (!match) throw new Error('Invalid photo');
    const bytes = Uint8Array.from(atob(value.slice(match[0].length)), (c) => c.charCodeAt(0));
    const image = new File([bytes], view + '.' + match[2], { type: match[1] });
    if (!(await validateImage(image)).valid) throw new Error('Invalid photo');
    profile.photos[view] = image;
  }
  if (!Object.keys(profile.photos).length) throw new Error('Missing photos');
  return profile;
}

// Fit each photo without cropping. Keep the same single-reference contract for all tools.
export async function characterSheet(photos: File[]): Promise<File> {
  if (!photos.length || photos.length > views.length) throw new Error('Invalid selection');
  if (photos.length === 1) return photos[0];
  const canvas = document.createElement('canvas');
  const columns = photos.length > 4 ? 3 : 2;
  const size = Math.floor(2048 / columns);
  canvas.width = size * columns;
  canvas.height = size * Math.ceil(photos.length / columns);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas unavailable');
  context.fillStyle = '#eeeeee';
  context.fillRect(0, 0, canvas.width, canvas.height);
  for (const [index, file] of photos.entries()) {
    const bitmap = await createImageBitmap(file);
    try {
      const scale = Math.min(size / bitmap.width, size / bitmap.height);
      const width = bitmap.width * scale,
        height = bitmap.height * scale;
      context.drawImage(
        bitmap,
        (index % columns) * size + (size - width) / 2,
        Math.floor(index / columns) * size + (size - height) / 2,
        width,
        height,
      );
    } finally {
      bitmap.close();
    }
  }
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob
          ? resolve(new File([blob], 'character.jpg', { type: blob.type }))
          : reject(new Error('Encoding failed')),
      'image/jpeg',
      0.92,
    ),
  );
}
