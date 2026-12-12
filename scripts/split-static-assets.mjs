import { copyFileSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, resolve, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkStaticAssetBudget } from './check-static-asset-budget.mjs';

// Preserve URLs and CSP. A reverse proxy can serve the original material path
// from object storage, with the rest of the site served by a smaller origin.
export function splitStaticAssets(source, destination) {
  const full = checkStaticAssetBudget(source);
  const media = join('images', 'tryon-materials');
  if (!statSync(join(source, media)).isDirectory()) throw Error('Missing material directory');
  if (!relative(source, destination).startsWith('..' + sep))
    throw Error('Choose a destination outside the build');
  mkdirSync(destination);
  for (const name of readdirSync(source, { recursive: true })) {
    const input = join(source, name);
    if (!statSync(input).isFile()) continue;
    const output = join(destination, name.startsWith(media + sep) ? 'materials' : 'site', name);
    mkdirSync(dirname(output), { recursive: true });
    copyFileSync(input, output);
  }
  const site = checkStaticAssetBudget(join(destination, 'site'));
  const materials = checkStaticAssetBudget(join(destination, 'materials'));
  if (site.bytes + materials.bytes !== full.bytes || site.files + materials.files !== full.files)
    throw Error('Incomplete asset split');
  return { full, site, materials };
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log(splitStaticAssets(resolve('dist'), resolve(process.argv[2] ?? 'dist-split')));
}
