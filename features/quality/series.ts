import { lookupImagePriceUsd } from '../../constants/imagePricing';
import { providerCapabilities } from '../../services/imageProviders/capabilities';
import type { ImageResolution } from '../../services/imageProviders/models';
import { providerOf } from '../../utils/modelCatalog';
import type { Metrics, Audit } from './analysis';

export const modes = ['compare', 'outfits', 'portraits', 'products', 'benchmark'] as const;
export type Mode = (typeof modes)[number];
export type Reference = { file: File; weight: number };
export interface Output {
  file: File;
  label: string;
  metrics: Metrics;
  model?: string;
  ms?: number;
  cost?: number;
  reported?: boolean;
  references: Reference[];
  match?: number;
  garment?: File;
  garmentMatch?: number;
  audit?: Audit;
}
export interface Plan {
  mode: Mode;
  views: Reference[];
  outfits: File[];
  prompt: string;
  scenes: string;
  preserve: boolean;
  models: string[];
  size: ImageResolution;
}
export function makeSeries(plan: Plan) {
  const { mode, prompt, views, preserve, models, size } = plan;
  const scenes = plan.scenes
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
  const references = views.filter((view) => view.weight > 0);
  const total = references.reduce((n, view) => n + view.weight, 0);
  if (!total || views.length > 4 || !models.length || mode === 'compare') return [];
  const detail =
    mode === 'products'
      ? 'Keep product geometry, material, text, label placement and color consistent in every shot.'
      : 'Keep one consistent subject, including face shape, hair and features across all views. Preserve natural hand anatomy.';
  const parts = references
    .map(
      ({ weight }, i) =>
        'Image ' + (i + 1) + ' reference priority ' + Math.round((100 * weight) / total) + '%',
    )
    .join(', ');
  const bases =
    mode === 'outfits'
      ? plan.outfits.map((garment, i) => ({ scene: 'Outfit ' + (i + 1), garment }))
      : mode === 'benchmark'
        ? models.map((model) => ({ scene: '', model }))
        : scenes.map((scene) => ({ scene }));
  if (bases.length > 12) return [];
  return bases.map((entry: { scene: string; model?: string; garment?: File }) => {
    const model = entry.model ?? models[0];
    const caps = providerCapabilities(providerOf(model), model);
    const images = references.map((view) => view.file);
    if (entry.garment) images.push(entry.garment);
    const description = [
      prompt.trim(),
      detail,
      parts,
      entry.garment
        ? 'Dress the subject in the garment from the last image. Copy only its clothing, not its wearer.'
        : entry.scene,
      preserve
        ? 'Retain seams, silhouette, exact fabric texture, print scale, logos and pattern alignment. Do not invent lettering.'
        : '',
      'Output a single photograph, no contact sheets.',
    ]
      .filter(Boolean)
      .join('\n');
    return {
      model,
      provider: caps.provider,
      images,
      description,
      references,
      garment: entry.garment,
      label: entry.scene || model,
      compatible:
        caps.supported && caps.resolutions.includes(size) && images.length <= caps.maxReferences,
      estimate: lookupImagePriceUsd(model, size),
    };
  });
}

export function score(row: Output) {
  const preservation = row.garmentMatch;
  const local =
    preservation === undefined
      ? row.metrics.score
      : Math.round(0.8 * row.metrics.score + 0.2 * preservation);
  return row.audit ? Math.round((local + row.audit.score) / 2) : local;
}
export function benchmarkReport(rows: Output[]) {
  return rows.map((row, index) => ({
    index: index + 1,
    model: row.model ?? 'local',
    score: score(row),
    exposure: row.metrics.exposure,
    composition: row.metrics.composition,
    detail: row.metrics.detail,
    visualOverlap: row.match,
    garmentOverlap: row.garmentMatch,
    auditScore: row.audit?.score,
    latencyMs: row.ms,
    usd: row.cost,
    source: row.model
      ? row.reported
        ? 'provider'
        : row.cost === undefined
          ? 'unknown'
          : 'estimate'
      : 'local',
  }));
}
