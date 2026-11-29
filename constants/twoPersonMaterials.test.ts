import { describe, expect, it } from 'vitest';
import { TWO_PERSON_MATERIALS } from './twoPersonMaterials';
import { TRYON_MATERIALS } from './tryOnMaterials';
import { encodeMaterialData, decodeMaterialData } from './compactMaterialData.mjs';

describe('lossless two-person runtime data', () => {
  it('supports an empty paired catalog without changing the general composition flow', () => {
    expect(decodeMaterialData(encodeMaterialData([]))).toEqual([]);
  });
  it('preserves every field, prompt, source, license and ordered identity', () => {
    expect(TWO_PERSON_MATERIALS).toEqual(TRYON_MATERIALS.filter((item) => item.subjectCount === 2));
  });
  it('round-trips unicode, repeated suffixes and differing scalar values', () => {
    const records = [
      { id: 'p-01', title: '雙人伸展。', pose: { view: 'front' } },
      { id: 'p-02', title: '雙人坐姿。', pose: { view: 'back' } },
    ];
    expect(decodeMaterialData(encodeMaterialData(records))).toEqual(records);
  });
});
