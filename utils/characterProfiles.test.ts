// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { importCharacter, exportCharacter, characterSheet, newProfile } from './characterProfiles';
vi.mock('./imageValidation', () => ({
  validateImage: async (file: File) => ({ valid: file.size > 0 }),
}));
const photo = new File(['view'], 'front.png', { type: 'image/png' });

describe('local character profiles', () => {
  it('exports only profile fields and imports as a new unsaved profile', async () => {
    const profile = {
      ...newProfile(),
      name: 'Rowan',
      id: 'private-id',
      description: 'Green coat',
      photos: { front: photo },
    };
    const blob = await exportCharacter(profile);
    const text = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = reject;
      reader.readAsText(blob);
    });
    expect(text).not.toContain('private-id');
    const restored = await importCharacter({ size: blob.size, text: async () => text } as File);
    expect(restored).toMatchObject({ id: '', name: 'Rowan', description: 'Green coat' });
    expect(restored.photos.front?.size).toBe(photo.size);
  });
  it('rejects remote or missing photos and invalid sheet selections', async () => {
    for (const photos of [
      { front: 'https://invalid.test/remote.jpg' },
      {},
      { left: 'data:image/svg+xml;base64,AAAA' },
    ]) {
      const text = JSON.stringify({ version: 1, name: 'Rowan', description: '', photos });
      await expect(
        importCharacter({ text: async () => text, size: text.length } as File),
      ).rejects.toThrow();
    }
    await expect(characterSheet([])).rejects.toThrow();
    await expect(characterSheet([photo])).resolves.toBe(photo);
  });
});
