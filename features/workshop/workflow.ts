import { tools, type Tool } from '../../constants/workshopTools';
import { providerSupportsNativeMask } from '../../services/imageProviders/types';
import { dataURLtoFile } from '../../utils/fileUtils';
import { runImageGeneration } from '../../services/gemini/runImageGeneration';
import type { ServiceSettings } from '../../services/gemini/shared';

export const formats = {
  'Square · 1080 × 1080': [1080, 1080],
  'Instagram · 1080 × 1350': [1080, 1350],
  'Story · 1080 × 1920': [1080, 1920],
  'YouTube · 1280 × 720': [1280, 720],
  'Cover · 1500 × 500': [1500, 500],
} as const;
export { tools, type Tool };
export const instructions: Partial<Record<Tool, string>> = {
  background: 'Replace only the background. Preserve the subject and harmonize shadows.',
  extend: 'Outpaint the empty border naturally. Do not change the original centered image.',
  poster:
    'Design a professional product advertising poster using the original product unchanged. Compose an editorial layout with legible typography, exact supplied headline and no invented claims.',
  eraseText:
    'Remove the specified unwanted text from this photo and reconstruct the underlying surface. Preserve product details and the rest of the image.',
  remove:
    'Erase the object in the specified rectangle. Reconstruct the underlying scene seamlessly.',
  product:
    'Create a premium commercial studio product photo. Preserve precise geometry, packaging text, logos and colours. Use realistic shadows.',
  model:
    'Show the product in the first image worn or held by an adult commercial model. Preserve product details and any supplied model identity.',
  hair: 'Restyle only the hair. Keep face, identity, expression and lighting unchanged.',
  makeup:
    'Apply photorealistic makeup only. Keep facial geometry, identity, expression and skin texture unchanged.',
};
export const filters = {
  Original: '',
  Film: 'sepia(22%) contrast(108%)',
  Mono: 'grayscale(100%)',
  Cool: 'hue-rotate(12deg) saturate(85%)',
  Warm: 'sepia(32%) saturate(115%)',
};
export function step(tool: Tool) {
  return {
    tool,
    format: Object.keys(formats)[0] as keyof typeof formats,
    text: '',
    color: '#ffffff',
    accent: '#9e3153',
    opacity: 85,
    position: 'right',
    brightness: 100,
    contrast: 100,
    saturation: 100,
    filter: 'Original' as keyof typeof filters,
    x: 30,
    y: 30,
    width: 40,
    height: 40,
    padding: 25,
  };
}
export type Step = ReturnType<typeof step>;
export function parseSteps(raw: unknown): Step[] {
  if (!Array.isArray(raw) || raw.length > 10 || !raw.length) throw Error('Invalid workflow');
  return raw.map((value) => {
    if (!value || !Object.hasOwn(tools, value.tool)) throw Error('Invalid step');
    const item = step(value.tool);
    for (const key of Object.keys(item) as (keyof Step)[]) {
      if (
        typeof value[key] !== typeof item[key] ||
        (typeof item[key] === 'number' &&
          (!Number.isFinite(value[key]) || value[key] < 0 || value[key] > 200))
      )
        throw Error('Invalid value');
      Object.assign(item, { [key]: value[key] });
    }
    if (
      !Object.hasOwn(formats, item.format) ||
      !Object.hasOwn(filters, item.filter) ||
      item.padding > 50 ||
      item.padding < 5 ||
      item.x + item.width > 100 ||
      item.y + item.height > 100 ||
      !['left', 'center', 'right'].includes(item.position) ||
      ![item.accent, item.color].every((c) => /^#[0-9a-f]{6}$/i.test(c)) ||
      item.opacity > 100 ||
      item.text.length > 1000
    )
      throw Error('Invalid options');
    return item;
  });
}
function surface(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  const ctx = c.getContext('2d');
  if (!ctx) throw Error('Canvas unavailable');
  return ctx;
}
// Slide a crop window over a low-resolution edge map, favouring the centre on ties.
export function bestWindow(weights: number[], size: number) {
  let best = 0,
    score = -1,
    sum = 0;
  for (let i = 0; i < weights.length; i++) {
    sum += weights[i];
    if (i >= size) sum -= weights[i - size];
    if (i + 1 < size) continue;
    const start = i + 1 - size;
    if (
      sum > score ||
      (sum === score &&
        Math.abs(2 * start + size - weights.length) < Math.abs(2 * best + size - weights.length))
    ) {
      best = start;
      score = sum;
    }
  }
  return best;
}
function focus(img: ImageBitmap, horizontal: boolean, ratio: number) {
  const n = 80,
    ctx = surface(n, n);
  ctx.drawImage(img, 0, 0, n, n);
  const pixels = ctx.getImageData(0, 0, n, n).data,
    weights = new Array<number>(n).fill(0);
  for (let y = 1; y < n; y++)
    for (let x = 1; x < n; x++) {
      const i = (y * n + x) * 4;
      for (let j = i; j < i + 3; j++)
        weights[horizontal ? x : y] +=
          Math.abs(pixels[j] - pixels[j - 4]) + Math.abs(pixels[j] - pixels[j - 4 * n]);
    }
  return Math.min(1 - ratio, bestWindow(weights, Math.max(1, Math.round(n * ratio))) / n);
}
function asFile(ctx: CanvasRenderingContext2D) {
  return dataURLtoFile(ctx.canvas.toDataURL(), 'stage.png');
}
async function render(file: File, s: Step, settings: ServiceSettings, reference?: File) {
  if (s.tool === 'cutout')
    return (await import('../../services/localEnhance')).removeBackground(file);
  const prompt = instructions[s.tool];
  if (prompt && s.tool !== 'remove' && s.tool !== 'extend') {
    return runImageGeneration({
      prompt: prompt + ' ' + s.text,
      images: s.tool === 'model' && reference ? [file, reference] : [file],
      settings,
      context: 'workshop/' + s.tool,
    });
  }
  const img = await createImageBitmap(file);
  try {
    const scale = Math.min(1, (prompt ? 1536 : 4096) / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * scale)),
      h = Math.max(1, Math.round(img.height * scale));
    const expand = s.tool === 'extend',
      p = expand ? s.padding / 100 : 0;
    const fit = ['resize', 'crop', 'brand'].includes(s.tool);
    const [W, H] = fit
      ? formats[s.format]
      : [Math.round(w * (1 + 2 * p)), Math.round(h * (1 + 2 * p))];
    const ctx = surface(W, H);
    if (prompt) {
      ctx.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
      const native = providerSupportsNativeMask(settings.provider);
      const mask = surface(W, H);
      mask.fillStyle = expand ? 'white' : 'black';
      mask.fillRect(0, 0, W, H);
      mask.fillStyle = expand ? 'black' : 'white';
      if (expand) mask.fillRect((W - w) / 2, (H - h) / 2, w, h);
      else
        mask.fillRect((W * s.x) / 100, (H * s.y) / 100, (W * s.width) / 100, (H * s.height) / 100);
      if (!native && !expand) {
        ctx.fillStyle = 'rgba(255,0,125,.34)';
        ctx.fillRect((W * s.x) / 100, (H * s.y) / 100, (W * s.width) / 100, (H * s.height) / 100);
      }
      const region = expand
        ? ' '
        : (native ? ' ' : ' Remove the pink selection tint as well. ') +
          'Target rectangle in percentages from top left: x ' +
          s.x +
          ', y ' +
          s.y +
          ', width ' +
          s.width +
          ', height ' +
          s.height +
          '. ';
      return runImageGeneration({
        prompt: prompt + region + s.text,
        images: [asFile(ctx)],
        mask: native ? asFile(mask) : undefined,
        settings,
        context: 'workshop/' + s.tool,
      });
    }
    if (s.tool === 'color') {
      ctx.filter = [
        filters[s.filter],
        'brightness(' +
          s.brightness +
          '%) contrast(' +
          s.contrast +
          '%) saturate(' +
          s.saturation +
          '%)',
      ]
        .join(' ')
        .trim();
    }
    if (s.tool === 'resize') {
      ctx.fillStyle = s.color;
      ctx.fillRect(0, 0, W, H);
      const k = Math.min(W / w, H / h);
      ctx.drawImage(img, (W - w * k) / 2, (H - h * k) / 2, w * k, h * k);
    } else if (fit) {
      const k = Math.max(W / img.width, H / img.height);
      const sw = W / k,
        sh = H / k;
      const horizontal = sw < img.width;
      const offset = focus(img, horizontal, horizontal ? sw / img.width : sh / img.height);
      ctx.drawImage(
        img,
        horizontal ? img.width * offset : 0,
        horizontal ? 0 : img.height * offset,
        sw,
        sh,
        0,
        0,
        W,
        H,
      );
    } else ctx.drawImage(img, 0, 0, W, H);
    if (s.tool === 'watermark' || s.tool === 'brand') {
      const brand = s.tool === 'brand';
      if (brand) {
        ctx.fillStyle = s.accent;
        ctx.fillRect(0, H * 0.84, W, H * 0.16);
      }
      ctx.globalAlpha = s.opacity / 100;
      ctx.fillStyle = s.color;
      ctx.textAlign = s.position as CanvasTextAlign;
      ctx.textBaseline = 'middle';
      ctx.font = '600 ' + Math.min(W * 0.06, H * 0.085) + 'px sans-serif';
      ctx.fillText(
        s.text,
        s.position === 'left' ? W * 0.05 : s.position === 'right' ? W * 0.95 : W / 2,
        H * 0.92,
        W * 0.9,
      );
    }
    return ctx.canvas.toDataURL('image/png');
  } finally {
    img.close();
  }
}
export async function runWorkflow(
  file: File,
  steps: Step[],
  settings: ServiceSettings,
  reference?: File,
) {
  let result = '';
  for (const s of steps) {
    settings.abortSignal?.throwIfAborted();
    result = await render(
      result ? dataURLtoFile(result, 'step.png') : file,
      s,
      settings,
      reference,
    );
  }
  return result;
}
