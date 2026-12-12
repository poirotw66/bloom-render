import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { setHistoryLabel, pruneHistoryLabels } from './historyLabels';
import { buildHistoryArchive, readHistoryArchive, historyVolumes } from './historyArchive';
import type { StoredHistoryItem } from './historyDb';

function record(options: Record<string, unknown> = {}): StoredHistoryItem {
  return {
    id: '../../private',
    type: 'tryon',
    timestamp: 42,
    blob: new Blob(['result bytes'], { type: 'image/webp' }),
    sourceBlob: new Blob(['person bytes'], { type: 'image/png' }),
    references: [
      {
        role: 'clothing',
        blob: new Blob(['shirt bytes'], { type: 'image/jpeg' }),
        name: '../../shirt.jpg',
      },
      {
        role: 'pose',
        blob: new Blob(['pose bytes'], { type: 'image/svg+xml' }),
        name: 'pose.svg',
        materialId: 'pose-standing',
      },
    ],
    options,
  };
}

const recipe = {
  v: 1,
  kind: 'tryon',
  materialIds: ['pose-standing'],
  settings: {
    background: 'studio',
    style: 'editorial_high',
    outputSize: '1K',
    aspectRatio: '9:16',
    quantity: 2,
    keepBackground: true,
    keepPose: false,
  },
};

describe('history archive', () => {
  it('exports exact output, source, references and portable generation metadata together', async () => {
    const blob = await buildHistoryArchive(
      [
        record({
          provider: 'gemini',
          model: 'test-model',
          clothingCount: 1,
          prompt: 'Use the first image as the person.',
          keepBackground: true,
          outputSize: '4K',
          effectiveOutputSize: '1K',
          recipe,
        }),
      ],
      new Date('2026-11-24T00:00:00Z'),
    );
    const zip = await JSZip.loadAsync(await blob.arrayBuffer());
    const manifest = JSON.parse(await zip.file('metadata.json')!.async('text'));
    expect(manifest).toMatchObject({
      app: 'BloomRender',
      version: 1,
      exportedAt: '2026-11-24T00:00:00.000Z',
    });
    const entry = manifest.records[0];
    expect(entry.options.recipe).toEqual(recipe);
    expect(entry.options.outputSize).toBe('4K');
    expect(entry.options.effectiveOutputSize).toBe('1K');
    expect(entry.inputsComplete).toBe(true);
    expect(entry.references.map((ref: { role: string }) => ref.role)).toEqual(['clothing', 'pose']);
    expect(await zip.file(entry.output)!.async('text')).toBe('result bytes');
    expect(await zip.file(entry.source)!.async('text')).toBe('person bytes');
    expect(await zip.file(entry.references[0].file)!.async('text')).toBe('shirt bytes');
    expect(await zip.file(entry.references[1].file)!.async('text')).toBe('pose bytes');
    expect(Object.keys(zip.files).every((path) => !path.includes('..'))).toBe(true);
  });

  it('does not export credentials, runtime URLs, unknown options or invalid recipes', async () => {
    const blob = await buildHistoryArchive([
      record({
        apiKey: 'secret-key',
        credentials: { key: 'nested-secret' },
        config: { apiKey: 'nested-secret' },
        model: 'model',
        prompt:
          'Photo blob:https://example.test/private data:image/png;base64,SECRET sk-proj-12345678901234567890',
        recipe: { ...recipe, apiKey: 'recipe-secret' },
        internalBlob: new Blob(['sensitive']),
      }),
    ]);
    const zip = await JSZip.loadAsync(await blob.arrayBuffer());
    const text = await zip.file('metadata.json')!.async('text');
    expect(text).not.toMatch(
      /secret-key|nested-secret|recipe-secret|SECRET|blob:|data:image|sk-proj/,
    );
    const options = JSON.parse(text).records[0].options;
    expect(Object.keys(options).sort()).toEqual(['model', 'prompt']);
  });

  it('exports old results with honest input completeness and no fabricated source or recipe', async () => {
    const legacy = record({ clothingCount: 2 });
    delete legacy.sourceBlob;
    delete legacy.references;
    const blob = await buildHistoryArchive([legacy]);
    const zip = await JSZip.loadAsync(await blob.arrayBuffer());
    const entry = JSON.parse(await zip.file('metadata.json')!.async('text')).records[0];
    expect(entry.inputsComplete).toBe(false);
    expect(entry.references).toEqual([]);
    expect(entry).not.toHaveProperty('source');
    expect(entry.options).not.toHaveProperty('recipe');
    expect(await zip.file(entry.output)!.async('text')).toBe('result bytes');
  });
});

describe('studio backup import', () => {
  it('remaps version links and restores labels, private sources and references', async () => {
    const parent = { ...record(), id: 'base', timestamp: 1 };
    const child = { ...record({ parentId: 'base' }), id: 'child' };
    setHistoryLabel('base', {
      name: 'Base portrait',
      favorite: true,
      tags: 'spring',
      collection: 'Family',
    });
    try {
      const archive = await buildHistoryArchive([child, parent]);
      const { items, labels } = await readHistoryArchive(archive);
      expect(items.map((item) => item.id)).not.toContain('base');
      expect(items[0].options?.parentId).toBe(items[1].id);
      expect(await items[0].blob.text()).toBe('result bytes');
      expect(await items[0].sourceBlob?.text()).toBe('person bytes');
      expect(items[0].references?.[1].materialId).toBe('pose-standing');
      expect(labels).toEqual([
        [
          items[1].id,
          { name: 'Base portrait', favorite: true, tags: 'spring', collection: 'Family' },
        ],
      ]);
    } finally {
      pruneHistoryLabels(['base']);
    }
  });
  it('rejects wrong archives and missing or cross-record image paths before storage', async () => {
    const archive = await buildHistoryArchive([record()]);
    const zip = await JSZip.loadAsync(await archive.arrayBuffer());
    const manifest = JSON.parse(await zip.file('metadata.json')!.async('text'));
    manifest.records[0].output = 'records/002/result.png';
    zip.file('metadata.json', JSON.stringify(manifest));
    zip.file('records/002/result.png', 'malformed');
    await expect(readHistoryArchive(await zip.generateAsync({ type: 'blob' }))).rejects.toThrow();
    await expect(readHistoryArchive(new Blob(['not a zip']))).rejects.toThrow();
  });
  it('round-trips workflow fields and strips unknown or secret step values', async () => {
    const item = {
      ...record({ steps: [{ tool: 'brand', color: '#abcdef', text: 'Test', apiKey: 'secret' }] }),
      type: 'workshop',
    };
    const { items } = await readHistoryArchive(await buildHistoryArchive([item]));
    expect(items[0].options?.steps).toEqual([{ tool: 'brand', color: '#abcdef', text: 'Test' }]);
  });
});
it('splits between complete records and checks image content on restore', async () => {
  const a = record(),
    b = { ...a, id: 'second' };
  expect(historyVolumes([a, b], 50)).toEqual([[a], [b]]);
  const zip = await JSZip.loadAsync(await (await buildHistoryArchive([a])).arrayBuffer());
  zip.file('records/001/result.webp', 'altered');
  await expect(readHistoryArchive(await zip.generateAsync({ type: 'blob' }))).rejects.toThrow();
  await expect(buildHistoryArchive([a, a])).rejects.toThrow();
});
it('restores graph parents and quality weights without leaking step credentials', async () => {
  const a = {
    ...record({ nodes: [{ parent: -1, step: { tool: 'color', apiKey: 'hidden' } }] }),
    type: 'flows',
  };
  const b = {
    ...record({ weights: [1, 0.5], negative: 'wires', apiKey: 'hidden' }),
    type: 'quality',
    id: 'second',
  };
  const { items } = await readHistoryArchive(await buildHistoryArchive([a, b]));
  expect(items[0].options).toEqual({ nodes: [{ parent: -1, step: { tool: 'color' } }] });
  expect(items[1].options).toEqual({ weights: [1, 0.5], negative: 'wires' });
});
