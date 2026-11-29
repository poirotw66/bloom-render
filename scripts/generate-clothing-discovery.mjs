import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deriveClothingFacets } from '../constants/clothingDiscoveryRules.mjs';

export function buildClothingDiscovery(materials) {
  const entries = Object.fromEntries(
    materials
      .filter(({ role }) => role === 'clothing')
      .map((material) => [material.id, deriveClothingFacets(material)]),
  );
  const coverage = Object.fromEntries(
    ['season', 'color', 'style', 'occasion'].map((key) => {
      const records = Object.values(entries);
      const tagged = records.filter((record) => record[key].length > 0).length;
      const values = {};
      for (const record of records)
        for (const value of record[key]) values[value] = (values[value] ?? 0) + 1;
      return [key, { tagged, unspecified: records.length - tagged, values }];
    }),
  );
  return {
    v: 1,
    method:
      'Explicit catalog text only. Season records the source grouping, not climate suitability. Colors include named accessories. Styles describe recorded fabric or pattern. Unstated occasions remain unknown.',
    rules: 'constants/clothingDiscoveryRules.mjs',
    coverage,
    entries,
  };
}

export function checkClothingDiscovery(materials, data) {
  return JSON.stringify(buildClothingDiscovery(materials)) === JSON.stringify(data)
    ? []
    : [
        'Clothing discovery metadata is stale or unsupported by catalog text. Run npm run materials:facets.',
      ];
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const materials = JSON.parse(
    fs.readFileSync(path.join(root, 'constants/tryOnMaterials.json'), 'utf8'),
  );
  const file = path.join(root, 'constants/clothingDiscovery.json');
  const generated = buildClothingDiscovery(materials);
  if (process.argv.includes('--check')) {
    const errors = fs.existsSync(file)
      ? checkClothingDiscovery(materials, JSON.parse(fs.readFileSync(file, 'utf8')))
      : ['Clothing discovery metadata is missing.'];
    if (errors.length) {
      console.error(errors.join('\n'));
      process.exitCode = 1;
    } else
      console.log(
        `Clothing discovery metadata passed: ${Object.keys(generated.entries).length} references`,
      );
  } else {
    fs.writeFileSync(file, JSON.stringify(generated, null, 2) + '\n');
    console.log(
      `Wrote clothing discovery metadata: ${Object.keys(generated.entries).length} references`,
    );
  }
}
