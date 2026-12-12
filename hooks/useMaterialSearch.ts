import { useEffect, useMemo, useRef, useState } from 'react';
import { TRYON_MATERIALS } from '../constants/tryOnMaterials';
import { getPoseSearchText } from '../constants/poseMetadata.mjs';
import { getClothingSearchText } from '../constants/clothingMetadata.mjs';
import { getClothingFacetSearchText } from '../constants/clothingDiscovery.mjs';
import {
  createMaterialSearchIndex,
  type SearchRow,
  type SearchResult,
} from '../utils/materialSearchIndex';

function rows(): SearchRow[] {
  return TRYON_MATERIALS.map((material) => [
    material.id,
    [
      material.title,
      material.titleZh,
      material.description,
      material.descriptionZh,
      getPoseSearchText(material),
      getClothingSearchText(material),
      getClothingFacetSearchText(material),
    ].join(' '),
  ]);
}

let localSearch: ReturnType<typeof createMaterialSearchIndex> | undefined;
function fallback(query: string) {
  localSearch ??= createMaterialSearchIndex(rows());
  return localSearch(query);
}

// Keep the previous result while a new query is pending. This avoids clearing
// selections or resetting pagination on an intermediate, empty result.
export function useMaterialSearch(query: string) {
  const worker = useRef<Worker | null>(null);
  const [local, setLocal] = useState(typeof Worker === 'undefined');
  const [result, setResult] = useState<SearchResult | null>(null);
  const active = Boolean(query.trim());

  useEffect(
    () => () => {
      worker.current?.terminate();
      worker.current = null;
    },
    [],
  );
  useEffect(() => {
    if (!active || local) return;
    const fail = () => {
      worker.current?.terminate();
      worker.current = null;
      setLocal(true);
    };
    try {
      const first = !worker.current;
      const current = (worker.current ??= new Worker(
        new URL('../utils/materialSearch.worker.ts', import.meta.url),
        { type: 'module' },
      ));
      current.onmessage = ({ data }: MessageEvent<SearchResult>) => {
        if (data.query === query) setResult(data);
      };
      current.onerror = fail;
      current.onmessageerror = fail;
      current.postMessage(first ? { query, rows: rows() } : { query });
      return () => {
        current.onmessage = null;
      };
    } catch {
      fail();
    }
  }, [query, active, local]);

  const resolved = useMemo(
    () => (!active ? null : local ? fallback(query) : result),
    [query, active, local, result],
  );
  return useMemo(() => (resolved ? new Set(resolved.ids) : null), [resolved]);
}
