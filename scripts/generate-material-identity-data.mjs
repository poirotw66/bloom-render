/** @license SPDX-License-Identifier: MIT */
import fs from 'node:fs';
import { format } from 'prettier';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const identities = JSON.parse(
  fs.readFileSync(path.join(root, 'constants/tryOnMaterialIdentities.json'), 'utf8'),
);
// A series digit advances its own counter by one, even for interleaved series.
// A jump is "~" followed by the series digit and a two-digit base-36 value.
const previous = [];
// Names outside these ranges always have a lossless literal fallback.
const series = [];
const literals = [];
const sequence = identities
  .map(({ id, role, subjectCount }) => {
    const digits = id.match(/\d+$/)?.[0];
    if (digits && Number(digits) < 36 ** 2) {
      const prefix = id.slice(0, -digits.length);
      let index = series.findIndex(
        (row) =>
          row.prefix === prefix &&
          row.width === digits.length &&
          row.role === role &&
          row.subjectCount === subjectCount,
      );
      if (index === -1 && series.length < 36)
        index = series.push({ prefix, width: digits.length, role, subjectCount }) - 1;
      if (index !== -1) {
        const next = Number(digits);
        const increment = previous[index] + 1 === next;
        previous[index] = next;
        const key = index.toString(36);
        return increment ? key : '~' + key + next.toString(36).padStart(2, '0');
      }
    }
    literals.push({ id, role, subjectCount });
    return '-';
  })
  .join('');
const data = { series, literals, sequence };
const file = path.join(root, 'constants/materialIdentityData.json');
if (process.argv.includes('--check')) {
  if (
    !fs.existsSync(file) ||
    JSON.stringify(JSON.parse(fs.readFileSync(file, 'utf8'))) !== JSON.stringify(data)
  ) {
    console.error('Compact material identity data is stale. Run npm run materials:identities.');
    process.exitCode = 1;
  } else
    console.log(
      `Compact identity data synchronized: ${identities.length} exact ordered identities`,
    );
} else
  fs.writeFileSync(file, await format(JSON.stringify(data), { parser: 'json', printWidth: 100 }));
