import {
  CLOTHING_FACET_OPTIONS,
  type ClothingFacetFilters,
} from '../constants/clothingDiscovery.mjs';
import { CLOTHING_CATEGORIES } from '../constants/clothingMetadata.mjs';
import { POSE_METADATA_FIELDS } from '../constants/poseMetadata.mjs';
import type { MaterialCollection } from '../components/MaterialPreferenceControls';

export const MATERIAL_BROWSER_STATE_KEY = 'bloom_material_browser';
export const EMPTY_CLOTHING_FACETS: ClothingFacetFilters = {
  season: '',
  color: '',
  style: '',
  occasion: '',
};
export interface MaterialBrowserState {
  query: string;
  collection: MaterialCollection;
  role: string;
  clothingCategory: string;
  clothingFacets: ClothingFacetFilters;
  poseFilters: { posture: string; view: string };
  page: number;
  variants: Record<string, string>;
  scrollY: number;
}
const defaults: MaterialBrowserState = {
  query: '',
  collection: 'all',
  role: 'all',
  clothingCategory: '',
  clothingFacets: EMPTY_CLOTHING_FACETS,
  poseFilters: { posture: '', view: '' },
  page: 1,
  variants: {},
  scrollY: 0,
};

export function readMaterialBrowserState(): MaterialBrowserState {
  try {
    const value = JSON.parse(sessionStorage.getItem(MATERIAL_BROWSER_STATE_KEY) || 'null');
    if (!value || typeof value !== 'object') return defaults;
    const text = (x: unknown) => (typeof x === 'string' && x.length <= 256 ? x : '');
    return {
      query: text(value.query),
      collection: ['all', 'favorites', 'recent'].includes(value.collection)
        ? value.collection
        : 'all',
      role: ['all', 'clothing', 'pose', 'lighting'].includes(value.role) ? value.role : 'all',
      clothingCategory: CLOTHING_CATEGORIES.includes(value.clothingCategory)
        ? value.clothingCategory
        : '',
      clothingFacets: Object.fromEntries(
        (Object.keys(EMPTY_CLOTHING_FACETS) as (keyof ClothingFacetFilters)[]).map((key) => [
          key,
          CLOTHING_FACET_OPTIONS[key].some((option) => option.value === value.clothingFacets?.[key])
            ? value.clothingFacets[key]
            : '',
        ]),
      ) as ClothingFacetFilters,
      poseFilters: {
        posture: POSE_METADATA_FIELDS.posture.includes(value.poseFilters?.posture)
          ? value.poseFilters.posture
          : '',
        view: POSE_METADATA_FIELDS.view.includes(value.poseFilters?.view)
          ? value.poseFilters.view
          : '',
      },
      page:
        Number.isSafeInteger(value.page) && value.page > 0 && value.page < 10000 ? value.page : 1,
      variants:
        value.variants && typeof value.variants === 'object'
          ? (Object.fromEntries(
              Object.entries(value.variants)
                .slice(0, 2000)
                .filter(([key, id]) => text(key) && text(id)),
            ) as Record<string, string>)
          : {},
      scrollY:
        Number.isFinite(value.scrollY) && value.scrollY >= 0 && value.scrollY < 10000000
          ? value.scrollY
          : 0,
    };
  } catch {
    return defaults;
  }
}

export function saveMaterialBrowserState(value: MaterialBrowserState) {
  try {
    sessionStorage.setItem(MATERIAL_BROWSER_STATE_KEY, JSON.stringify(value));
  } catch {
    /* Browsing works without storage. */
  }
}
