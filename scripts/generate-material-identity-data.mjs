/** @license SPDX-License-Identifier: MIT */
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const identities = JSON.parse(
  fs.readFileSync(path.join(root, 'constants/tryOnMaterialIdentities.json'), 'utf8'),
);
let previous = '';
const encoded = identities.map(({ id, role, subjectCount }) => {
  let common = 0;
  while (common < previous.length && common < id.length && previous[common] === id[common])
    common++;
  const code = role === 'clothing' ? 0 : role === 'lighting' ? 2 : subjectCount === 2 ? 3 : 1;
  const row = `${common.toString(36)}:${code}${id.slice(common)}`;
  previous = id;
  return row;
});
const data = encoded.join('\n');
const file = path.join(root, 'constants/materialIdentityData.json');
if (process.argv.includes('--check')) {
  if (
    !fs.existsSync(file) ||
    JSON.stringify(JSON.parse(fs.readFileSync(file, 'utf8'))) !== JSON.stringify(data)
  ) {
    console.error('Compact material identity data is stale. Run npm run materials:identities.');
    process.exitCode = 1;
  } else
    console.log(`Compact identity data synchronized: ${encoded.length} exact ordered identities`);
} else fs.writeFileSync(file, JSON.stringify(data) + '\n');
