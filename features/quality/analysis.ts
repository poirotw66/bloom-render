const clamp = (value: number) => Math.round(Math.max(0, Math.min(100, value)));
export interface Metrics {
  exposure: number;
  detail: number;
  composition: number;
  signature: number[];
  score: number;
}

/** Transparent local pixel heuristics. Avoid inferring identity or anatomy from these signals. */
export function measure(data: Uint8ClampedArray, w: number, h: number): Metrics {
  const count = w * h;
  if (!count || data.length !== count * 4) throw new Error('error.invalid_request');
  const luminance = new Float32Array(count);
  const signature = Array<number>(32).fill(0);
  let clipped = 0,
    totalEdge = 0,
    border = 0,
    cx = 0,
    cy = 0;
  for (let i = 0; i < count; i++) {
    const opacity = data[i * 4 + 3] / 255;
    const channel = (c: number) => data[4 * i + c] * opacity + 255 * (1 - opacity);
    const value = 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
    luminance[i] = value;
    if (value < 6 || value > 249) clipped++;
    for (let c = 0; c < 3; c++) signature[c * 8 + Math.floor(channel(c) / 32)]++;
    const x = i % w,
      y = Math.floor(i / w);
    const edge =
      (x ? Math.abs(value - luminance[i - 1]) : 0) + (y ? Math.abs(value - luminance[i - w]) : 0);
    signature[24 + Math.min(7, Math.floor(edge / 12))]++;
    totalEdge += edge;
    cx += (edge * (x + 0.5)) / w;
    cy += (edge * (y + 0.5)) / h;
    if (x < 0.05 * w || x >= 0.95 * w || y < 0.05 * h || y >= 0.95 * h) border += edge;
  }
  const exposure = clamp(100 * (1 - clipped / count));
  const detail = clamp(100 * Math.min(1, totalEdge / (count * 22)));
  const displacement = Math.hypot(cx / totalEdge - 0.5, cy / totalEdge - 0.5);
  const composition =
    totalEdge > 1
      ? clamp(
          100 -
            130 * Math.max(0, displacement - 0.16) -
            120 * Math.max(0, border / totalEdge - 0.22),
        )
      : 0;
  return {
    exposure,
    detail,
    composition,
    signature: signature.map((value) => value / count),
    score: clamp(0.35 * exposure + 0.35 * detail + 0.3 * composition),
  };
}

export function visualMatch(result: Metrics, views: { metrics: Metrics; weight: number }[]) {
  const total = views.reduce((n, view) => n + view.weight, 0);
  if (!total) return undefined;
  return clamp(
    (100 *
      views.reduce((sum, view) => {
        const overlap = result.signature.reduce(
          (n, value, index) => n + Math.min(value, view.metrics.signature[index]),
          0,
        );
        return sum + (view.weight * overlap) / 4;
      }, 0)) /
      total,
  );
}

export async function inspect(file: File): Promise<Metrics> {
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    const scale = 192 / Math.max(bitmap.width, bitmap.height);
    const w = (canvas.width = Math.max(1, Math.round(bitmap.width * scale)));
    const h = (canvas.height = Math.max(1, Math.round(bitmap.height * scale)));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('error.invalid_request');
    context.drawImage(bitmap, 0, 0, w, h);
    return measure(context.getImageData(0, 0, w, h).data, w, h);
  } finally {
    bitmap.close();
  }
}

export interface Audit {
  face: string;
  hands: string;
  composition: string;
  consistency: string;
  preservation: string;
  score: number;
}
export function parseAudit(raw: string): Audit {
  const audit = JSON.parse(
    raw
      .trim()
      .replace(/^```(?:json)?/i, '')
      .replace(/```$/, ''),
  );
  if (
    !Number.isFinite(audit?.score) ||
    audit.score < 0 ||
    audit.score > 100 ||
    !['face', 'hands', 'composition', 'consistency', 'preservation'].every(
      (key) => typeof audit[key] === 'string' && audit[key].length <= 800,
    )
  )
    throw new Error('error.invalid_request');
  return audit;
}
