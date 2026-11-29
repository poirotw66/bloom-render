/** @license SPDX-License-Identifier: MIT */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { encodeMaterialData, decodeMaterialData } from '../constants/compactMaterialData.mjs';
import { isTwoPersonPose } from '../constants/materialCompatibility.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const catalog = JSON.parse(
  fs.readFileSync(path.join(root, 'constants/tryOnMaterials.json'), 'utf8'),
);
const selected = catalog.filter(isTwoPersonPose);
const target = path.join(root, 'constants/twoPersonMaterials.json');
const compactTarget = path.join(root, 'constants/twoPersonMaterialData.json');
const compact = encodeMaterialData(selected);
if (JSON.stringify(decodeMaterialData(compact)) !== JSON.stringify(selected))
  throw new Error('Material data round-trip failed.');
if (process.argv.includes('--check')) {
  if (
    !fs.existsSync(compactTarget) ||
    JSON.stringify(JSON.parse(fs.readFileSync(compactTarget, 'utf8'))) !== JSON.stringify(compact)
  ) {
    console.error('Compact two-person data is stale. Run npm run materials:two-person.');
    process.exitCode = 1;
  }
  const actual = fs.existsSync(target) ? JSON.parse(fs.readFileSync(target, 'utf8')) : null;
  if (JSON.stringify(actual) !== JSON.stringify(selected)) {
    console.error('Two-person materials are stale. Run npm run materials:two-person.');
    process.exitCode = 1;
  } else console.log(`Two-person catalog synchronized: ${selected.length} exact references`);
} else {
  fs.writeFileSync(compactTarget, JSON.stringify(compact) + '\n');
  fs.writeFileSync(target, JSON.stringify(selected, null, 2) + '\n');
  console.log(`Wrote ${selected.length} two-person references without the full catalog dependency`);
}
