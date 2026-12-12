import type { HistoryEntry } from './historyDb';
import type { HistoryLabel } from './historyLabels';
export const HISTORY_TYPES = [
  'all',
  'generate',
  'editor',
  'idphoto',
  'portrait',
  'themed',
  'travel',
  'couple',
  'group',
  'tryon',
  'restore',
  'enhance',
  'multi-person',
  'style-collage',
  'layers',
  'quality',
  'flows',
  'convert',
  'workshop',
] as const;

export type HistoryFilterType = (typeof HISTORY_TYPES)[number];

export function matchesHistoryQuery(
  item: HistoryEntry,
  label: HistoryLabel | undefined,
  query: string,
) {
  return (
    !query ||
    [item.type, label?.name, label?.collection, label?.tags, ...Object.values(item.options ?? {})]
      .join(' ')
      .toLowerCase()
      .includes(query)
  );
}
