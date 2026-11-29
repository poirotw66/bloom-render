export type ClothingFacetKey = 'season' | 'color' | 'style' | 'occasion';
export type ClothingFacetFilters = Record<ClothingFacetKey, string>;
export type ClothingFacets = Record<ClothingFacetKey, readonly string[]>;
export interface ClothingFacetOption {
  value: string;
  label: readonly [string, string];
}
export const CLOTHING_FACET_OPTIONS: Readonly<
  Record<ClothingFacetKey, readonly ClothingFacetOption[]>
>;
export const CLOTHING_FACET_COUNTS: Readonly<
  Record<ClothingFacetKey, Readonly<Record<string, number>>>
>;
export function getClothingFacets(material: { id: string; role: string }): ClothingFacets;
export function matchesClothingFacets(
  material: { id: string; role: string },
  filters?: Partial<ClothingFacetFilters>,
): boolean;
export function getClothingFacetSearchText(material: { id: string; role: string }): string;
