import { readFileSync } from 'node:fs';
import { supportsSinglePersonTryOn } from '../../constants/materialCompatibility.mjs';
import { groupMaterials } from '../../constants/materialGroups';
import type { TryOnMaterial } from '../../constants/tryOnMaterials';

const materials: TryOnMaterial[] = JSON.parse(
  readFileSync(new URL('../../constants/tryOnMaterials.json', import.meta.url), 'utf8'),
);
export const MATERIAL_GROUP_COUNT = groupMaterials(materials).length;
export const MATERIAL_CLOTHING_COUNT = materials.filter((item) => item.role === 'clothing').length;
export const getClothingCategoryCount = (category: string) =>
  materials.filter((item) => item.clothing?.category === category).length;

export const MATERIAL_PICKER_GROUP_COUNT = groupMaterials(
  materials.filter(supportsSinglePersonTryOn),
).length;
