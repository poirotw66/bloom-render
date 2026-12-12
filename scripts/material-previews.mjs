import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import sharp from 'sharp';

// Generate display thumbnails at build time, with bounded native decoder concurrency.
// Leave SVGs, model inputs, full-screen viewer and downloads untouched.
export async function buildMaterialPreviews(root, outDir, cacheDir) {
  const materials = JSON.parse(
    await readFile(resolve(root, 'constants/tryOnMaterials.json'), 'utf8'),
  );
  const jobs = materials.filter((row) => /\.(webp|png)$/.test(row.image));
  const destination = resolve(outDir, 'previews/materials');
  const cache = resolve(cacheDir, 'material-thumbnails');
  await mkdir(destination, { recursive: true });
  await mkdir(cache, { recursive: true });
  let bytes = 0;
  async function generate() {
    while (jobs.length) {
      const { id, image } = jobs.pop();
      if (
        !/^[a-z0-9-]+$/.test(id) ||
        !/^images\/tryon-materials\/[a-z0-9-]+\.(webp|png)$/.test(image)
      )
        throw Error('Invalid material preview source: ' + image);
      const source = await readFile(resolve(root, 'public', image));
      const hash = createHash('sha256').update('320x320-q76-v1').update(source).digest('hex');
      const file = resolve(cache, hash + '.webp');
      let preview;
      try {
        preview = await readFile(file);
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
        preview = await sharp(source)
          .resize(320, 320, { fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 76, effort: 2 })
          .toBuffer();
        await writeFile(file, preview);
      }
      await writeFile(resolve(destination, id + '.webp'), preview);
      bytes += preview.byteLength;
    }
  }
  await Promise.all(Array.from({ length: 4 }, generate));
  return bytes;
}
