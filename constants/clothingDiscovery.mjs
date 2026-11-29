import data from './clothingDiscovery.json' with { type: 'json' };
import { CLOTHING_FACET_OPTIONS } from './clothingDiscoveryRules.mjs';

export { CLOTHING_FACET_OPTIONS };
export const CLOTHING_FACET_COUNTS = Object.freeze(
  Object.fromEntries(
    Object.entries(CLOTHING_FACET_OPTIONS).map(([key, options]) => [
      key,
      Object.fromEntries(
        options.map(({ value }) => [
          value,
          value === 'unspecified'
            ? data.coverage[key].unspecified
            : (data.coverage[key].values[value] ?? 0),
        ]),
      ),
    ]),
  ),
);
const empty = Object.freeze({ season: [], color: [], style: [], occasion: [] });

export function getClothingFacets(material) {
  return material.role === 'clothing' ? (data.entries[material.id] ?? empty) : empty;
}

export function matchesClothingFacets(material, filters = {}) {
  const facets = getClothingFacets(material);
  return Object.keys(CLOTHING_FACET_OPTIONS).every((key) => {
    const value = filters[key];
    return (
      !value ||
      (material.role === 'clothing' &&
        (value === 'unspecified' ? facets[key].length === 0 : facets[key].includes(value)))
    );
  });
}

export function getClothingFacetSearchText(material) {
  if (material.role !== 'clothing') return '';
  const facets = getClothingFacets(material);
  return Object.entries(CLOTHING_FACET_OPTIONS)
    .flatMap(([key, options]) =>
      options.filter(({ value }) => facets[key].includes(value)).flatMap(({ label }) => label),
    )
    .join(' ');
}
