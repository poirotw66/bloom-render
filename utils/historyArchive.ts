import type { StoredHistoryItem } from './historyDb';
import type JSZip from 'jszip';
import { getHistoryLabels, normalizeLabel, type HistoryLabel } from './historyLabels';
import { historyVersions, prepareHistoryImages } from './historyVersions';
import { generateHistoryId, normalizeHistoryReferences } from './historyDb';
import { parseTryOnRecipe } from '../types/tryOnRecipe';

const COMMON_OPTIONS = [
  'provider',
  'model',
  'prompt',
  'aspectRatio',
  'outputSize',
  'effectiveOutputSize',
  'imageSize',
  'quantity',
  'variationIndex',
];
const FEATURE_OPTIONS: Record<string, readonly string[]> = {
  generate: ['numberOfImages', 'hasReference', 'compare', 'slotIndex', 'resolvedPrompt'],
  editor: ['tab', 'retouchMode'],
  idphoto: ['retouchLevel', 'idType', 'outputSpec', 'printSize', 'clothingOption', 'batchIndex'],
  portrait: ['portraitType', 'outputSpec'],
  themed: ['themeType'],
  travel: ['sceneId', 'style', 'isGroup', 'weather', 'time'],
  couple: ['style', 'fileCount'],
  group: ['style', 'fileCount'],
  tryon: ['background', 'style', 'clothingCount', 'keepBackground', 'keepPose'],
  restore: ['colorize', 'upscaleAfter'],
  enhance: ['task'],
  'style-collage': ['layoutMode', 'showLabels', 'showBorder', 'gap', 'exportFormat'],
  'multi-person': ['templateId', 'poseId', 'fileCount'],
  layers: ['style', 'mode', 'weight', 'batchIndex'],
  quality: ['mode', 'negative', 'scene', 'size', 'ratio', 'preserve', 'resolvedPrompt'],
  flows: ['style', 'mode', 'weight', 'batchIndex'],
  convert: ['style', 'mode', 'weight', 'batchIndex'],
  workshop: ['batchIndex'],
};

function safeText(value: string, limit = 2000): string {
  return value
    .slice(0, limit)
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/(?:blob:|data:)[^\s"'<>]+/gi, '[redacted]')
    .replace(/\b(?:sk-[A-Za-z0-9_-]{12,}|AIza[A-Za-z0-9_-]{20,})\b/g, '[redacted]');
}

/** An explicit allowlist keeps old arbitrary options and credentials out of portable archives. */
export function historyArchiveOptions(item: StoredHistoryItem): Record<string, unknown> {
  const source = item.options ?? {};
  const result: Record<string, unknown> = {};
  for (const key of [...COMMON_OPTIONS, ...(FEATURE_OPTIONS[item.type] ?? [])]) {
    const value = source[key];
    if (typeof value === 'string')
      result[key] = safeText(value, key === 'prompt' || key === 'resolvedPrompt' ? 16000 : 2000);
    else if (typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value)))
      result[key] = value;
  }
  if (item.type === 'tryon') {
    const recipe = parseTryOnRecipe(source.recipe);
    if (recipe)
      result.recipe =
        recipe.promptOverride === undefined
          ? recipe
          : { ...recipe, promptOverride: safeText(recipe.promptOverride, 8000) };
  }
  if (
    item.type === 'generate' &&
    Array.isArray(source.materialIds) &&
    source.materialIds.length <= 9 &&
    source.materialIds.every(
      (id) => typeof id === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) && id.length <= 64,
    )
  ) {
    result.materialIds = [...source.materialIds];
  }
  if (
    item.type === 'quality' &&
    Array.isArray(source.weights) &&
    source.weights.length <= 32 &&
    source.weights.every(Number.isFinite)
  )
    result.weights = [...source.weights];
  if (
    item.type === 'flows' &&
    Array.isArray(source.nodes) &&
    source.nodes.length <= 20 &&
    source.nodes.every((n, i) => Number.isInteger(n?.parent) && n.parent >= -1 && n.parent < i)
  ) {
    result.nodes = source.nodes.map((n) => ({
      parent: n.parent,
      step: (
        historyArchiveOptions({ ...item, type: 'workshop', options: { steps: [n.step] } })
          .steps as unknown[]
      )[0],
    }));
  }
  if (item.type === 'workshop' && Array.isArray(source.steps) && source.steps.length <= 10) {
    const keys = [
      'tool',
      'format',
      'text',
      'color',
      'accent',
      'opacity',
      'position',
      'brightness',
      'contrast',
      'saturation',
      'filter',
      'x',
      'y',
      'width',
      'height',
      'padding',
    ];
    result.steps = source.steps.map((step) => {
      const row: Record<string, string | number> = {};
      for (const key of keys) {
        const value = step?.[key];
        if (typeof value === 'string') row[key] = safeText(value, 1000);
        else if (typeof value === 'number' && Number.isFinite(value)) row[key] = value;
      }
      return row;
    });
  }
  if (item.type === 'style-collage' && Array.isArray(source.selectedIds)) {
    result.selectedIds = source.selectedIds
      .slice(0, 12)
      .filter((v) => typeof v === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(v));
  }
  return result;
}

function extension(blob: Blob): string {
  const formats: Record<string, string> = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'image/avif': 'avif',
    'image/svg+xml': 'svg',
  };
  return formats[blob.type] ?? 'bin';
}

/** Results and input blobs travel together. Names are generated, never interpreted as paths. */
export async function buildHistoryArchive(
  items: readonly StoredHistoryItem[],
  now = new Date(),
): Promise<Blob> {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const records = [];
  const ids = new Set<string>();
  for (const item of items) {
    const id = safeText(item.id, 128);
    check(
      id &&
        !ids.has(id) &&
        Object.hasOwn(FEATURE_OPTIONS, item.type) &&
        Number.isSafeInteger(item.timestamp) &&
        item.timestamp >= 0 &&
        item.timestamp <= Date.now() + 86400000 &&
        item.blob.type !== 'image/svg+xml',
    );
    ids.add(id);
  }
  const sums: Record<string, string> = {};
  async function attach(path: string, image: Blob) {
    check(image.size > 0 && image.size <= 64 * MiB && extension(image) !== 'bin');
    const bytes = await image.arrayBuffer();
    sums[path] = await checksum(bytes);
    zip.file(path, bytes, { date: now, createFolders: false });
  }
  const { parents } = historyVersions(items);
  const labels = getHistoryLabels();
  for (const [index, item] of items.entries()) {
    const directory = `records/${String(index + 1).padStart(3, '0')}`;
    const output = `${directory}/result.${extension(item.blob)}`;
    await attach(output, item.blob);
    const source = item.sourceBlob
      ? `${directory}/source.${extension(item.sourceBlob)}`
      : undefined;
    if (source && item.sourceBlob) await attach(source, item.sourceBlob);
    const references = [];
    for (const [referenceIndex, ref] of (
      normalizeHistoryReferences(item.references) ?? []
    ).entries()) {
      const file = `${directory}/${ref.role}-${referenceIndex + 1}.${extension(ref.blob)}`;
      await attach(file, ref.blob);
      references.push({
        role: ref.role,
        file,
        ...(ref.materialId && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(ref.materialId)
          ? { materialId: ref.materialId.slice(0, 64) }
          : {}),
      });
    }
    const options = historyArchiveOptions(item);
    const clothingCount = references.filter((ref) => ref.role === 'clothing').length;
    const label = labels.get(item.id);
    const parent = parents.get(item.id);
    records.push({
      ...(parent ? { parentId: safeText(parent, 128) } : {}),
      ...(label
        ? {
            label: normalizeLabel({
              favorite: label.favorite,
              tags: safeText(label.tags),
              name: label.name && safeText(label.name),
              collection: label.collection && safeText(label.collection),
            }),
          }
        : {}),
      id: safeText(item.id, 128),
      type: safeText(item.type, 64),
      timestamp: Number.isFinite(item.timestamp) ? item.timestamp : null,
      output,
      ...(source ? { source } : {}),
      references,
      options,
      ...(item.type === 'tryon'
        ? {
            inputsComplete: Boolean(
              source &&
              clothingCount > 0 &&
              (typeof options.clothingCount !== 'number' ||
                options.clothingCount === clothingCount),
            ),
          }
        : {}),
    });
  }
  const metadata = JSON.stringify(
    {
      app: 'BloomRender',
      type: 'generation-history',
      version: 1,
      checksums: sums,
      exportedAt: now.toISOString(),
      records,
    },
    null,
    2,
  );
  check(new Blob([metadata]).size <= 16 * MiB && records.length > 0 && records.length <= 1000);
  zip.file('metadata.json', metadata, { date: now });
  const output = await zip.generateAsync({ type: 'blob' });
  check(output.size <= maxArchive);
  return output;
}

async function checksum(bytes: ArrayBuffer) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (n) =>
    n.toString(16).padStart(2, '0'),
  ).join('');
}

// Each volume is independent. Reserve space for ZIP headers and metadata.
export function historyVolumes(items: readonly StoredHistoryItem[], limit = 240 * MiB) {
  const volumes: StoredHistoryItem[][] = [];
  let part: StoredHistoryItem[] = [];
  let size = 0;
  for (const item of items) {
    const bytes =
      item.blob.size +
      (item.sourceBlob?.size ?? 0) +
      (item.references ?? []).reduce((total, ref) => total + ref.blob.size, 0);
    check(bytes <= maxArchive - 18 * MiB && Object.hasOwn(FEATURE_OPTIONS, item.type));
    if (part.length && (part.length >= 200 || size + bytes > limit)) {
      volumes.push(part);
      part = [];
      size = 0;
    }
    part.push(item);
    size += bytes;
  }
  if (part.length) volumes.push(part);
  return volumes;
}
export async function downloadHistoryArchive(items: readonly StoredHistoryItem[]): Promise<void> {
  const parts = historyVolumes(items);
  const stamp = Date.now();
  for (const [i, part] of parts.entries()) {
    const blob = await buildHistoryArchive(part);
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download =
      'bloomrender-history-' +
      stamp +
      (parts.length > 1 ? '-' + (i + 1) + '-of-' + parts.length : '') +
      '.zip';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
}

const MiB = 1024 * 1024;
const maxArchive = 512 * MiB;
const formats: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  avif: 'image/avif',
  svg: 'image/svg+xml',
};

function check(condition: unknown): asserts condition {
  if (!condition) throw new Error('Invalid or oversized history backup');
}

/** Never trust entry sizes from ZIP headers. Stop decompression at the byte limit. */
function readEntry(zip: JSZip, path: string, limit: number, type: string) {
  const file = zip.file(path);
  check(file && !file.dir && file.unsafeOriginalName === path);
  // JSZip exposes internalStream on ZipObject but only types the stream helper.
  const stream = (
    file as JSZip.JSZipObject & {
      internalStream(format: 'uint8array'): JSZip.JSZipStreamHelper<Uint8Array>;
    }
  ).internalStream('uint8array');
  return new Promise<Blob>((resolve, reject) => {
    const chunks: BlobPart[] = [];
    let bytes = 0;
    stream
      .on('data', (chunk) => {
        bytes += chunk.byteLength;
        if (bytes > limit) {
          stream.pause();
          reject(new Error('Backup too large'));
        } else chunks.push(new Uint8Array(chunk));
      })
      .on('error', reject)
      .on('end', () => resolve(new Blob(chunks, { type })))
      .resume();
  });
}

/** Validate the complete backup before issuing a single additive IndexedDB transaction. */
export async function readHistoryArchive(file: Blob) {
  check(file.size > 0 && file.size <= maxArchive);
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const manifest = JSON.parse(
    await (await readEntry(zip, 'metadata.json', 16 * MiB, 'application/json')).text(),
  );
  check(
    manifest?.app === 'BloomRender' &&
      manifest.version === 1 &&
      manifest.type === 'generation-history' &&
      Array.isArray(manifest.records) &&
      manifest.records.length > 0 &&
      manifest.records.length <= 1000,
  );
  const ids = new Map<string, string>();
  for (const record of manifest.records) {
    check(
      typeof record?.id === 'string' &&
        record.id.length <= 128 &&
        !ids.has(record.id) &&
        typeof record.type === 'string' &&
        Object.hasOwn(FEATURE_OPTIONS, record.type) &&
        Number.isSafeInteger(record.timestamp) &&
        record.timestamp >= 0 &&
        record.timestamp <= Date.now() + 86400000,
    );
    ids.set(record.id, generateHistoryId(record.type));
  }
  let remaining = maxArchive;
  const items: StoredHistoryItem[] = [];
  const labels: [string, HistoryLabel][] = [];
  for (const [index, record] of manifest.records.entries()) {
    const directory = 'records/' + String(index + 1).padStart(3, '0') + '/';
    const image = async (path: unknown, name: string) => {
      check(typeof path === 'string');
      const ext = path.split('.').pop()!;
      check(
        Object.hasOwn(formats, ext) &&
          path === directory + name + '.' + ext &&
          (ext !== 'svg' || name !== 'result'),
      );
      const blob = await readEntry(zip, path, Math.min(remaining, 64 * MiB), formats[ext]);
      check(blob.size);
      if (manifest.checksums !== undefined)
        check(manifest.checksums?.[path] === (await checksum(await blob.arrayBuffer())));
      remaining -= blob.size;
      return blob;
    };
    const id = ids.get(record.id)!;
    const item: StoredHistoryItem = {
      id,
      type: record.type,
      timestamp: record.timestamp,
      blob: await image(record.output, 'result'),
    };
    if (record.source !== undefined) item.sourceBlob = await image(record.source, 'source');
    check(Array.isArray(record.references) && record.references.length <= 9);
    item.references = [];
    for (const [i, ref] of record.references.entries()) {
      check(typeof ref?.role === 'string' && /^[a-z]{1,16}$/.test(ref.role));
      const name = ref.role + '-' + (i + 1);
      const blob = await image(ref.file, name);
      const materialId =
        typeof ref.materialId === 'string' && /^[a-z0-9-]{1,64}$/.test(ref.materialId)
          ? ref.materialId
          : undefined;
      const normalized = normalizeHistoryReferences([
        { role: ref.role, blob, name: ref.file.slice(directory.length), materialId },
      ]);
      check(
        normalized?.length === 1 &&
          (ref.role !== 'person' ||
            ['quality', 'multi-person', 'workshop', 'flows'].includes(item.type)),
      );
      item.references.push(normalized[0]);
    }
    item.options = historyArchiveOptions({ ...item, options: record.options });
    const parent = ids.get(record.parentId);
    if (parent && parent !== id) item.options.parentId = parent;
    if (record.label) labels.push([id, normalizeLabel({ ...record.label, trashedAt: undefined })]);
    await prepareHistoryImages(item);
    items.push(item);
  }
  return { items, labels };
}
