import { describe, it, expect } from 'vitest';
import { packCatalog, browserDiscovery } from './material-catalog-plugin.mjs';
import { decodeMaterialData } from '../constants/compactMaterialData.mjs';
import materials from '../constants/tryOnMaterials.json';
import discovery from '../constants/clothingDiscovery.json';
import { checkCatalogBudget } from './check-bundle-budget.mjs';

describe('production catalog', () => {
  it('preserves every ordered reference, prompt, license and nested metadata field', () => {
    const runs = packCatalog(materials);
    expect(runs.flatMap((run) => (Array.isArray(run) ? run : decodeMaterialData(run)))).toEqual(
      materials,
    );
    expect(Buffer.byteLength(JSON.stringify(runs))).toBeLessThan(400 * 1024);
  });
  it('omits audit evidence only in the browser and keeps all facet counts and values', () => {
    const result = browserDiscovery(discovery);
    expect(result.coverage).toEqual(discovery.coverage);
    for (const [id, { evidence, ...facets }] of Object.entries(discovery.entries)) {
      expect(evidence).toBeDefined();
      expect(result.entries[id]).toEqual(facets);
    }
  });
  it('rejects unsplit and oversized shards', () => {
    const manifest = [0, 1, 2].map((i) => ({ name: 'catalog-' + i, file: i + '.js' }));
    expect(() => checkCatalogBudget({}, () => new Uint8Array())).toThrow('Missing');
    expect(() => checkCatalogBudget(manifest, () => new Uint8Array(161 * 1024))).toThrow('budget');
    expect(() => checkCatalogBudget(manifest, () => new Uint8Array(150 * 1024))).toThrow('budget');
    expect(checkCatalogBudget(manifest, () => new Uint8Array(100))).toEqual({
      shards: 3,
      bytes: 300,
      largest: 100,
    });
  });
});
