import { describe, expect, it } from 'vitest';
import { historySummary, type StoredHistoryItem } from './historyDb';
import { historyVersions, prepareHistoryImages } from './historyVersions';

describe('studio versions', () => {
  it('groups source siblings and tool handoffs while preserving branch parents', () => {
    const versions = historyVersions([
      { id: 'edit', timestamp: 4, sourceDigest: 'first', resultDigest: 'third' },
      { id: 'override', timestamp: 3, sourceDigest: 'first', options: { parentId: 'sibling' } },
      { id: 'sibling', timestamp: 2, sourceDigest: 'portrait', resultDigest: 'second' },
      { id: 'base', timestamp: 1, sourceDigest: 'portrait', resultDigest: 'first' },
      { id: 'separate', timestamp: 0 },
    ]);
    expect(versions.parents.get('edit')).toBe('base');
    expect(versions.parents.get('override')).toBe('sibling');
    expect(versions.family('base')).toEqual(['base', 'sibling', 'override', 'edit']);
    expect(versions.family('separate')).toEqual(['separate']);
  });
  it('matches identical bytes and stores no images in the searchable index', async () => {
    const item: StoredHistoryItem = {
      id: 'one',
      type: 'enhance',
      timestamp: 1,
      sourceBlob: new Blob(['same']),
      blob: new Blob(['same']),
      references: [{ role: 'person', name: 'other', blob: new Blob(['x']) }],
    };
    await prepareHistoryImages(item);
    const row = historySummary(item);
    expect(row.resultDigest).toMatch(/^[a-f0-9]{64}$/);
    expect(row.sourceDigest).toBe(row.resultDigest);
    expect(row.bytes).toBe(9);
    expect(Object.values(row).some((v) => v instanceof Blob)).toBe(false);
    expect(row).not.toHaveProperty('references');
  });
});
