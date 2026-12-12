import { TRYON_MATERIALS } from '../constants/tryOnMaterials';

// Keep material loading off the quick commands path. Build the bilingual index once,
// sharing it across palette openings and keyboard/pointer selection changes.
export const materialIndex = TRYON_MATERIALS.map(
  ({ id, title, titleZh, description, descriptionZh, role }) => ({
    id,
    title,
    titleZh,
    keywords:
      `${title} ${titleZh} ${description} ${descriptionZh} ${role} ${id}`.toLocaleLowerCase(),
  }),
);
