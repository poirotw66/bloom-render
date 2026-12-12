import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { encodeMaterialData } from '../constants/compactMaterialData.mjs';

// Compress contiguous runs so pagination, examples and canonical order stay identical.
// Different metadata shapes (including optional fields) always start a new run.
export function packCatalog(materials) {
  const runs = [];
  for (const row of materials) {
    const shape = JSON.stringify(row, (_, value) => (typeof value === 'string' ? '' : value));
    if (runs.at(-1)?.shape !== shape || runs.at(-1).rows.length >= 240)
      runs.push({ shape, rows: [] });
    runs.at(-1).rows.push(row);
  }
  return runs.map(({ rows }) => {
    const encoded = encodeMaterialData(rows);
    return JSON.stringify(encoded).length < JSON.stringify(rows).length ? encoded : rows;
  });
}

// Keep editorial evidence in the canonical JSON used by audits and MCP.
export function browserDiscovery({ coverage, entries }) {
  return {
    coverage,
    entries: Object.fromEntries(
      Object.entries(entries).map(([id, facets]) => {
        const { season, color, style, occasion } = facets;
        return [id, { season, color, style, occasion }];
      }),
    ),
  };
}

const shardPrefix = '\0bloom:catalog-';
export function catalogChunk(id) {
  if (id.startsWith(shardPrefix)) return id.slice('\0bloom:'.length);
}

/** @returns {import('vite').Plugin} */
export function materialCatalogPlugin() {
  const shards = new Map();
  let root, cacheDir;
  return {
    name: 'material-catalog',
    enforce: 'pre',
    apply: 'build',
    configResolved(config) {
      root = resolve(config.root, 'constants');
      cacheDir = config.cacheDir;
    },
    async writeBundle({ dir }) {
      const { buildMaterialPreviews } = await import('./material-previews.mjs');
      const bytes = await buildMaterialPreviews(resolve(root, '..'), dir, cacheDir);
      if (bytes > 16 * 1024 * 1024) this.error('Material preview budget exceeded: ' + bytes);
      console.log('Material preview bytes: ' + bytes);
    },
    resolveId(source, importer) {
      if (shards.has(source)) return source;
      if (source === './tryOnMaterials.json' && importer?.endsWith('/constants/tryOnMaterials.ts'))
        return '\0bloom:materials';
      if (
        source === './clothingDiscovery.json' &&
        importer?.endsWith('/constants/clothingDiscovery.mjs')
      )
        return '\0bloom:facets';
    },
    load(id) {
      if (shards.has(id)) return 'export default ' + JSON.stringify(shards.get(id));
      if (id !== '\0bloom:materials' && id !== '\0bloom:facets') return;
      const file = resolve(
        root,
        id === '\0bloom:materials' ? 'tryOnMaterials.json' : 'clothingDiscovery.json',
      );
      this.addWatchFile(file);
      const data = JSON.parse(readFileSync(file, 'utf8'));
      if (id === '\0bloom:facets')
        return 'export default ' + JSON.stringify(browserDiscovery(data));
      const chunks = [];
      for (const run of packCatalog(data)) {
        if (!chunks.length || chunks.at(-1).size > 80000) chunks.push({ size: 0, runs: [] });
        chunks.at(-1).runs.push(run);
        chunks.at(-1).size += Buffer.byteLength(JSON.stringify(run));
      }
      const imports = chunks.map(({ runs }, index) => {
        const key = shardPrefix + index;
        shards.set(key, runs);
        return 'import part' + index + ' from ' + JSON.stringify(key) + ';';
      });
      return [
        'import {decodeMaterialData} from ' +
          JSON.stringify(resolve(root, 'compactMaterialData.mjs')) +
          ';',
        ...imports,
        'export default [' +
          chunks.map((_, index) => '...part' + index).join(',') +
          '].flatMap(run => Array.isArray(run) ? run : decodeMaterialData(run));',
      ].join('\n');
    },
  };
}
