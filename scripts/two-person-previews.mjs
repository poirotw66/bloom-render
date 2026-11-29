/** Deterministic display derivatives; model inputs retain the original file bytes. */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { getMultiPersonViralTemplateCards } from '../constants/viralTemplateCards.ts';
import { generatedImageDimensions } from './generated-image-dimensions.mjs';
const root = process.cwd(),
  publicDir = path.join(root, 'public');
const poses = JSON.parse(
  fs.readFileSync(path.join(root, 'constants/twoPersonMaterials.json'), 'utf8'),
);
const jobs = [
  ...poses.map((p) => ({
    source: p.image,
    image: `previews/two-person/${p.id}.webp`,
    width: 256,
    height: 256,
  })),
  ...getMultiPersonViralTemplateCards().flatMap((p) => [
    {
      source: p.thumbnail,
      image: `previews/two-person/style-${p.id}.webp`,
      width: 128,
      height: 128,
    },
    {
      source: p.thumbnail,
      image: `previews/two-person/style-gallery-${p.id}.webp`,
      width: 256,
      height: 192,
    },
  ]),
];
const hash = (file) =>
  createHash('sha256')
    .update(fs.readFileSync(path.join(publicDir, file)))
    .digest('hex');
const manifestPath = path.join(publicDir, 'previews/two-person/manifest.json');
if (process.argv.includes('--check')) {
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  if (manifest.images.length !== jobs.length)
    throw new Error('Preview inventory changed. Run npm run materials:previews.');
  for (const job of jobs) {
    const record = manifest.images.find((item) => item.image === job.image);
    const bytes = fs.readFileSync(path.join(publicDir, job.image));
    const dimensions = generatedImageDimensions(bytes, 'webp');
    if (
      !record ||
      record.source !== job.source ||
      record.width !== job.width ||
      record.height !== job.height ||
      record.sourceSha256 !== hash(job.source) ||
      record.sha256 !== hash(job.image) ||
      dimensions?.width !== job.width ||
      dimensions?.height !== job.height
    )
      throw new Error(`Preview changed: ${job.image}`);
  }
  console.log(
    `Display derivative sources, dimensions and hashes verified: ${jobs.length}; original sources unchanged`,
  );
} else {
  const result = spawnSync(
    'uv',
    ['run', '--with', 'pillow', 'python', 'scripts/prepare-two-person-previews.py'],
    { input: JSON.stringify(jobs), encoding: 'utf8', stdio: ['pipe', 'inherit', 'inherit'] },
  );
  if (result.status !== 0) throw new Error('Preview conversion failed');
  fs.writeFileSync(
    manifestPath,
    JSON.stringify(
      {
        v: 1,
        use: 'Display-only derivatives of existing assets. Original licenses unchanged; these files are never model inputs.',
        images: jobs.map((job) => ({
          ...job,
          sourceSha256: hash(job.source),
          sha256: hash(job.image),
        })),
      },
      null,
      2,
    ) + '\n',
  );
}
