/** @license SPDX-License-Identifier: MIT */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isTwoPersonPose } from '../constants/materialCompatibility.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const catalog = JSON.parse(
  fs.readFileSync(path.join(root, 'constants/tryOnMaterials.json'), 'utf8'),
);
const selected = catalog.filter(isTwoPersonPose);
const target = path.join(root, 'constants/twoPersonMaterials.json');
if (process.argv.includes('--check')) {
  const actual = fs.existsSync(target) ? JSON.parse(fs.readFileSync(target, 'utf8')) : null;
  if (JSON.stringify(actual) !== JSON.stringify(selected)) {
    console.error('Two-person materials are stale. Run npm run materials:two-person.');
    process.exitCode = 1;
  } else console.log(`Two-person catalog synchronized: ${selected.length} exact references`);
} else {
  fs.writeFileSync(target, JSON.stringify(selected, null, 2) + '\n');
  console.log(`Wrote ${selected.length} two-person references without the full catalog dependency`);
}
