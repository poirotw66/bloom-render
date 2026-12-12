import { defaults, type LUT, parseCube, grade } from './color';
import { surface, selectionSize, invert } from './masks';

export const blends = [
  'source-over',
  'multiply',
  'screen',
  'overlay',
  'darken',
  'lighten',
  'soft-light',
  'hard-light',
  'difference',
  'color',
  'luminosity',
] as const;
export const fonts = [
  'sans-serif',
  'serif',
  'monospace',
  'Georgia',
  'Arial',
  'Verdana',
  'Courier New',
  'Noto Sans TC',
];
export const maxLayers = 24;
export function layer(
  name: string,
  image: HTMLCanvasElement | null,
  width: number,
  height: number,
) {
  const w = image?.width ?? width * 0.72;
  const h = image?.height ?? height * 0.18;
  const factor = Math.min(1, width / w, height / h);
  return {
    id: crypto.randomUUID(),
    name,
    visible: true,
    opacity: 100,
    blend: 'source-over' as (typeof blends)[number],
    x: width / 2,
    y: height / 2,
    w: Math.round(w * factor) || 1,
    h: Math.round(h * factor) || 1,
    angle: 0,
    skew: 0,
    flipX: false,
    flipY: false,
    image,
    mask: null as HTMLCanvasElement | null,
    text: name,
    font: fonts[0],
    bold: true,
    fill: '#ffffff',
    outline: '#171417',
    stroke: 0,
    shadow: 0,
    color: { ...defaults },
    lut: undefined as LUT | undefined,
  };
}
export type Layer = ReturnType<typeof layer>;
export type Project = {
  width: number;
  height: number;
  layers: Layer[];
  selection: HTMLCanvasElement | null;
};
export function blank(width = 1080, height = 1080): Project {
  return { width, height, layers: [], selection: null };
}

export type Timeline = {
  past: Project[];
  present: Project;
  future: Project[];
  key?: string;
  time?: number;
};
export function initial(present: Project): Timeline {
  return { past: [], present, future: [] };
}
export function change(
  state: Timeline,
  next: Project | 'undo' | 'redo',
  key?: string,
  time = Date.now(),
): Timeline {
  const { past, present, future } = state;
  if (next === 'undo')
    return past.length
      ? { past: past.slice(0, -1), present: past[past.length - 1], future: [present, ...future] }
      : state;
  if (next === 'redo')
    return future.length
      ? { past: [...past, present], present: future[0], future: future.slice(1) }
      : state;
  const group = key && state.key === key && time - (state.time ?? 0) < 650;
  return {
    past: group ? past : [...past.slice(-29), present],
    present: next,
    future: [],
    key,
    time,
  };
}
export function matrix(l: Layer) {
  return new DOMMatrix()
    .translate(l.x, l.y)
    .rotate(l.angle)
    .skewX(l.skew)
    .scale(l.flipX ? -l.w : l.w, l.flipY ? -l.h : l.h)
    .translate(-0.5, -0.5);
}

/** Map the document selection into the layer's local unit square so masks travel with transforms. */
export function toLayerMask(p: Project, l: Layer, selection: HTMLCanvasElement, hide = false) {
  const ctx = surface(...selectionSize(l.image?.width ?? l.w, l.image?.height ?? l.h));
  ctx.scale(ctx.canvas.width, ctx.canvas.height);
  const m = matrix(l).inverse();
  ctx.transform(m.a, m.b, m.c, m.d, m.e, m.f);
  ctx.drawImage(selection, 0, 0, p.width, p.height);
  return hide ? invert(ctx.canvas) : ctx.canvas;
}
export function toSelection(p: Project, l: Layer) {
  const ctx = surface(...selectionSize(p.width, p.height));
  ctx.scale(ctx.canvas.width / p.width, ctx.canvas.height / p.height);
  const m = matrix(l);
  ctx.transform(m.a, m.b, m.c, m.d, m.e, m.f);
  if (l.mask) ctx.drawImage(l.mask, 0, 0, 1, 1);
  return ctx.canvas;
}

function drawText(ctx: CanvasRenderingContext2D, l: Layer) {
  const { width: w, height: h } = ctx.canvas;
  const lines = l.text.split('\n');
  ctx.font = (l.bold ? 'bold ' : '') + '100px "' + l.font + '", ' + l.font;
  const size = Math.min(
    h / (1.3 * lines.length),
    (100 * w * 0.91) / Math.max(1, ...lines.map((t) => ctx.measureText(t).width)),
  );
  ctx.font = (l.bold ? 'bold ' : '') + size + 'px "' + l.font + '", ' + l.font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = l.fill;
  ctx.strokeStyle = l.outline;
  ctx.lineWidth = (size * l.stroke) / 100;
  ctx.lineJoin = 'round';
  ctx.shadowColor = 'rgba(0,0,0,.8)';
  ctx.shadowBlur = (size * l.shadow) / 100;
  ctx.shadowOffsetY = (size * l.shadow) / 180;
  lines.forEach((text, i) => {
    const y = h / 2 + (i - (lines.length - 1) / 2) * size * 1.15;
    if (l.stroke) ctx.strokeText(text, w / 2, y);
    ctx.fillText(text, w / 2, y);
  });
}

export function renderLayer(l: Layer, maxEdge: number) {
  const edited =
    l.lut ||
    Object.keys(defaults).some(
      (k) => l.color[k as keyof typeof defaults] !== defaults[k as keyof typeof defaults],
    );
  if (l.image && !l.mask && !edited) return l.image;
  const w = l.image?.width ?? l.w,
    h = l.image?.height ?? l.h;
  const scale = Math.min(1, maxEdge / Math.max(w, h));
  const ctx = surface(w * scale, h * scale);
  const { width, height } = ctx.canvas;
  if (l.image) ctx.drawImage(l.image, 0, 0, width, height);
  else drawText(ctx, l);
  if (edited) {
    const pixels = ctx.getImageData(0, 0, width, height);
    grade(pixels.data, l.color, l.lut);
    ctx.putImageData(pixels, 0, 0);
  }
  if (l.mask) {
    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(l.mask, 0, 0, width, height);
  }
  return ctx.canvas;
}

export function render(p: Project, maxEdge = 4096, white = false) {
  const scale = Math.min(1, maxEdge / Math.max(p.width, p.height));
  const ctx = surface(p.width * scale, p.height * scale);
  ctx.scale(ctx.canvas.width / p.width, ctx.canvas.height / p.height);
  for (const l of p.layers) {
    if (!l.visible || !l.opacity) continue;
    ctx.save();
    ctx.globalAlpha = l.opacity / 100;
    ctx.globalCompositeOperation = l.blend;
    const m = matrix(l);
    ctx.transform(m.a, m.b, m.c, m.d, m.e, m.f);
    ctx.drawImage(renderLayer(l, maxEdge), 0, 0, 1, 1);
    ctx.restore();
  }
  // Flatten after all blend modes have seen the same transparent background as the preview.
  if (white) {
    ctx.globalCompositeOperation = 'destination-over';
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, p.width, p.height);
  }
  return ctx.canvas;
}

export function encode(canvas: HTMLCanvasElement, type = 'image/png') {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(Error('Export'))), type, 0.95),
  );
}

function check(condition: unknown): asserts condition {
  if (!condition) throw Error('Invalid project');
}
export async function decodeImage(file: Blob, maxMiB = 50) {
  check(
    file.size > 0 &&
      file.size <= maxMiB * 1024 * 1024 &&
      file.type.startsWith('image/') &&
      file.type !== 'image/svg+xml',
  );
  const img = await createImageBitmap(file);
  try {
    const k = Math.min(1, 4096 / Math.max(img.width, img.height));
    const ctx = surface(img.width * k, img.height * k);
    ctx.drawImage(img, 0, 0, ctx.canvas.width, ctx.canvas.height);
    return ctx.canvas;
  } finally {
    img.close();
  }
}

export function serialize(p: Project) {
  const files: string[] = [];
  const ids = new Map<HTMLCanvasElement, number>();
  function asset(canvas: HTMLCanvasElement | null) {
    if (!canvas) return null;
    if (!ids.has(canvas)) {
      ids.set(canvas, files.length);
      files.push(canvas.toDataURL());
    }
    return ids.get(canvas);
  }
  const layers = p.layers.map((l) => ({
    ...l,
    image: asset(l.image),
    mask: asset(l.mask),
    lut: l.lut && { name: l.lut.name, source: l.lut.source },
  }));
  return JSON.stringify({
    format: 'BloomLayers',
    version: 1,
    width: p.width,
    height: p.height,
    layers,
    selection: asset(p.selection),
    files,
  });
}

function dimension(n: unknown): n is number {
  return Number.isInteger(n) && Number(n) > 0 && Number(n) <= 4096;
}
export async function deserialize(text: string): Promise<Project> {
  check(text.length <= 180 * 1024 * 1024);
  const data = JSON.parse(text);
  check(
    data?.format === 'BloomLayers' &&
      data.version === 1 &&
      dimension(data.width) &&
      dimension(data.height) &&
      Array.isArray(data.layers) &&
      data.layers.length <= maxLayers &&
      Array.isArray(data.files) &&
      data.files.length <= maxLayers * 2 + 1,
  );
  const images: HTMLCanvasElement[] = [];
  let pixels = 0;
  for (const value of data.files) {
    check(typeof value === 'string' && value.startsWith('data:image/png;base64,iVBORw0KGgo'));
    const header = atob(value.slice(22, 54));
    const view = new DataView(Uint8Array.from(header, (c) => c.charCodeAt(0)).buffer);
    const w = view.getUint32(16),
      h = view.getUint32(20);
    check(dimension(w) && dimension(h) && (pixels += w * h) <= 64_000_000);
    const response = await fetch(value);
    const image = await decodeImage(await response.blob(), 72);
    check(image.width === w && image.height === h);
    images.push(image);
  }
  function asset(index: unknown) {
    if (index === null) return null;
    check(typeof index === 'number' && Number.isInteger(index) && images[index]);
    return images[index];
  }
  const project = blank(data.width, data.height);
  project.selection = asset(data.selection);
  for (const item of data.layers) {
    check(item && typeof item.name === 'string' && item.name.length <= 120);
    const l = layer(item.name, asset(item.image), data.width, data.height);
    for (const key of [
      'x',
      'y',
      'w',
      'h',
      'angle',
      'skew',
      'opacity',
      'stroke',
      'shadow',
    ] as const) {
      const n = item[key];
      check(Number.isFinite(n) && Math.abs(n) <= 32768);
      l[key] = n;
    }
    check(
      l.w >= 1 &&
        l.h >= 1 &&
        l.w <= 16384 &&
        l.h <= 16384 &&
        Math.abs(l.angle) <= 180 &&
        Math.abs(l.skew) <= 70 &&
        l.opacity >= 0 &&
        l.opacity <= 100 &&
        l.stroke >= 0 &&
        l.stroke <= 25 &&
        l.shadow >= 0 &&
        l.shadow <= 50,
    );
    for (const key of ['visible', 'flipX', 'flipY', 'bold'] as const) {
      check(typeof item[key] === 'boolean');
      l[key] = item[key];
    }
    check(
      blends.includes(item.blend) &&
        fonts.includes(item.font) &&
        typeof item.text === 'string' &&
        item.text.length <= 500,
    );
    check(
      [item.fill, item.outline].every((c) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c)),
    );
    l.blend = item.blend;
    l.font = item.font;
    l.text = item.text;
    l.fill = item.fill;
    l.outline = item.outline;
    l.mask = asset(item.mask);
    for (const key of Object.keys(defaults) as (keyof typeof defaults)[]) {
      const n = item.color?.[key];
      check(Number.isFinite(n) && Math.abs(n) <= 300);
      l.color[key] = n;
    }
    const c = l.color;
    check(
      [c.shadows, c.midtones, c.highlights, c.black, c.white].every((v) => v >= 0 && v <= 255) &&
        c.white > c.black &&
        c.gamma >= 10 &&
        Math.abs(c.hue) <= 180 &&
        [c.saturation, c.lightness, c.warmth, c.tint].every((v) => Math.abs(v) <= 100) &&
        c.mix >= 0 &&
        c.mix <= 100,
    );
    if (item.lut) {
      check(
        typeof item.lut.source === 'string' &&
          typeof item.lut.name === 'string' &&
          item.lut.name.length <= 120,
      );
      l.lut = parseCube(item.lut.source, item.lut.name);
    }
    project.layers.push(l);
  }
  return project;
}
