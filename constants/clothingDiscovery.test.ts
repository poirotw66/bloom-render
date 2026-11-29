import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TRYON_MATERIALS } from './tryOnMaterials';
import {
  CLOTHING_FACET_OPTIONS,
  CLOTHING_FACET_COUNTS,
  getClothingFacets,
  matchesClothingFacets,
  getClothingFacetSearchText,
} from './clothingDiscovery.mjs';
import { deriveClothingFacets } from './clothingDiscoveryRules.mjs';
import {
  buildClothingDiscovery,
  checkClothingDiscovery,
} from '../scripts/generate-clothing-discovery.mjs';

const catalog = JSON.parse(fs.readFileSync('constants/tryOnMaterials.json', 'utf8'));
const data = JSON.parse(fs.readFileSync('constants/clothingDiscovery.json', 'utf8'));

describe('recorded clothing discovery', () => {
  it('filters season, color and explicit garment looks together', () => {
    const outfit = TRYON_MATERIALS.find(({ id }) => id === 'outfit-aut-0001')!;
    expect(matchesClothingFacets(outfit, { season: 'autumn', color: 'red', style: 'denim' })).toBe(
      true,
    );
    expect(matchesClothingFacets(outfit, { color: 'brown' })).toBe(true);
    expect(matchesClothingFacets(outfit, { season: 'summer' })).toBe(false);
    expect(matchesClothingFacets(outfit, { color: 'purple' })).toBe(false);
    expect(matchesClothingFacets(outfit, { occasion: 'office' })).toBe(false);
    expect(matchesClothingFacets(outfit, { occasion: 'unspecified' })).toBe(true);
  });

  it('leaves unstated seasons and occasions unknown instead of inferring from a garment', () => {
    const jacket = TRYON_MATERIALS.find(({ id }) => id === 'navy-tailored-jacket')!;
    expect(getClothingFacets(jacket).season).toEqual([]);
    expect(getClothingFacets(jacket).occasion).toEqual([]);
    expect(matchesClothingFacets(jacket, { season: 'unspecified' })).toBe(true);
    expect(
      deriveClothingFacets({ description: 'A lace skirt, blazer and boots.' }).occasion,
    ).toEqual([]);
    expect(deriveClothingFacets({ description: 'A heavy wool coat.' }).season).toEqual([]);
  });

  it('supports bilingual search vocabulary without inventing tags for unknown references', () => {
    const outfit = TRYON_MATERIALS.find(({ id }) => id === 'outfit-aut-0001')!;
    expect(getClothingFacetSearchText(outfit)).toContain('秋季');
    expect(getClothingFacetSearchText(outfit)).toContain('牛仔');
    expect(CLOTHING_FACET_OPTIONS.occasion.find(({ value }) => value === 'office')?.label).toEqual([
      'Office',
      '通勤',
    ]);
    expect(CLOTHING_FACET_OPTIONS.season.at(-1)?.label).toEqual(['Unspecified', '未標示']);
    const unknown = { id: 'custom-unrecorded', role: 'clothing' };
    expect(getClothingFacets(unknown).color).toEqual([]);
    expect(matchesClothingFacets(unknown, { color: 'blue' })).toBe(false);
    expect(matchesClothingFacets(unknown, { color: 'unspecified' })).toBe(true);
    expect(
      matchesClothingFacets({ id: 'pose-relaxed-front', role: 'pose' }, { color: 'unspecified' }),
    ).toBe(false);
  });

  it('uses explicit words for occasions and does not match color substrings', () => {
    expect(
      deriveClothingFacets({ description: 'Casual office workwear with a floral blouse.' })
        .occasion,
    ).toEqual(['everyday', 'office']);
    const neutral = deriveClothingFacets({
      description: 'A structured garment with a fitted neckline.',
    });
    expect(neutral.color).toEqual([]);
    expect(neutral.style).toEqual([]);
    expect(deriveClothingFacets({ descriptionZh: '粉紅色蕾絲洋裝，適合聚會。' }).occasion).toEqual([
      'party',
    ]);
  });

  it('covers every production clothing ID with reproducible text evidence', () => {
    expect(Object.keys(data.entries)).toEqual(
      catalog
        .filter((m: { role: string }) => m.role === 'clothing')
        .map((m: { id: string }) => m.id),
    );
    expect(checkClothingDiscovery(catalog, data)).toEqual([]);
    expect(CLOTHING_FACET_COUNTS.occasion.party).toBe(49);
    expect(CLOTHING_FACET_COUNTS.occasion.office).toBe(0);
    const clothing = catalog.filter((m: { role: string }) => m.role === 'clothing');
    expect(CLOTHING_FACET_COUNTS.occasion.unspecified).toBe(
      clothing.filter((m: { id: string; role: string }) =>
        matchesClothingFacets(m, { occasion: 'unspecified' }),
      ).length,
    );
    expect(data.coverage.occasion.tagged + data.coverage.occasion.unspecified).toBe(
      clothing.length,
    );
    expect(buildClothingDiscovery(catalog)).toEqual(buildClothingDiscovery(catalog));
    for (const material of catalog.filter((m: { role: string }) => m.role === 'clothing')) {
      const entry = data.entries[material.id];
      for (const key of ['season', 'color', 'style', 'occasion']) {
        expect(new Set(entry[key]).size).toBe(entry[key].length);
        for (const value of entry[key]) {
          const evidence = entry.evidence[key][value];
          expect(material[evidence.field]).toContain(evidence.text);
        }
      }
    }
  });

  it('rejects missing, fabricated, invalid and stale metadata', () => {
    const fabricated = structuredClone(data);
    fabricated.entries['white-oxford-shirt'].occasion = ['office'];
    expect(checkClothingDiscovery(catalog, fabricated)).toHaveLength(1);
    const missing = structuredClone(data);
    delete missing.entries['white-oxford-shirt'];
    expect(checkClothingDiscovery(catalog, missing)).toHaveLength(1);
    const extra = structuredClone(data);
    extra.entries['fake-id'] = data.entries['white-oxford-shirt'];
    expect(checkClothingDiscovery(catalog, extra)).toHaveLength(1);
    const changed = structuredClone(catalog);
    changed[0].description = 'A purple pleated shirt for office workwear.';
    expect(checkClothingDiscovery(changed, data)).toHaveLength(1);
  });
});
