import { copyFileSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, resolve, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkStaticAssetBudget } from './check-static-asset-budget.mjs';

// Preserve URLs and CSP. A reverse proxy can serve the original material path
// from object storage, with the rest of the site served by a smaller origin.
export function splitStaticAssets(source, destination, partitioned = false) {
  const full = checkStaticAssetBudget(source);
  const media = join('images', 'tryon-materials');
  if (!statSync(join(source, media)).isDirectory()) throw Error('Missing material directory');
  if (!relative(source, destination).startsWith('..' + sep))
    throw Error('Choose a destination outside the build');
  mkdirSync(destination);
  if (partitioned) mkdirSync(join(destination, 'media'));
  for (const name of readdirSync(source, { recursive: true })) {
    const input = join(source, name);
    if (!statSync(input).isFile()) continue;
    const material = name.startsWith(media + sep);
    const secondary =
      partitioned &&
      ((material && name.endsWith('.png')) ||
        name.startsWith(join('images', 'scenes') + sep) ||
        (name.startsWith('assets' + sep) && name.endsWith('.wasm')));
    const output = join(destination, secondary ? 'media' : material ? 'materials' : 'site', name);
    mkdirSync(dirname(output), { recursive: true });
    copyFileSync(input, output);
  }
  const site = checkStaticAssetBudget(join(destination, 'site'));
  const materials = checkStaticAssetBudget(join(destination, 'materials'));
  const extra = partitioned
    ? checkStaticAssetBudget(join(destination, 'media'))
    : { bytes: 0, files: 0 };
  if (
    site.bytes + materials.bytes + extra.bytes !== full.bytes ||
    site.files + materials.files + extra.files !== full.files
  )
    throw Error('Incomplete asset split');
  if (
    partitioned &&
    (site.bytes > 90_000_000 || Math.max(materials.bytes, extra.bytes) > 350_000_000)
  )
    throw Error('Deployment partition exceeds budget');
  return { full, site, materials, ...(partitioned ? { media: extra } : {}) };
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  console.log(
    splitStaticAssets(
      resolve('dist'),
      resolve(args.find((arg) => arg !== '--partitioned') ?? 'dist-split'),
      args.includes('--partitioned'),
    ),
  );
}
