export type Point = { x: number; y: number };
export type Tool = 'move' | 'rectangle' | 'lasso' | 'brush' | 'erase' | 'maskErase';
export type MaskAction = 'grow' | 'shrink' | 'feather';
export function surface(w: number, h: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w));
  canvas.height = Math.max(1, Math.round(h));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw Error('Canvas');
  return ctx;
}
export function copy(input: HTMLCanvasElement) {
  const ctx = surface(input.width, input.height);
  ctx.drawImage(input, 0, 0);
  return ctx;
}
export function invert(input: HTMLCanvasElement) {
  const ctx = surface(input.width, input.height);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, input.width, input.height);
  ctx.globalCompositeOperation = 'destination-out';
  ctx.drawImage(input, 0, 0);
  return ctx.canvas;
}
export function selectionSize(w: number, h: number) {
  const scale = Math.min(1, 1536 / Math.max(w, h));
  return [Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale))] as const;
}
export function paint(
  ctx: CanvasRenderingContext2D,
  points: Point[],
  tool: Tool,
  diameter: number,
  subtract: boolean,
) {
  if (!points.length) return;
  ctx.save();
  ctx.globalCompositeOperation = subtract ? 'destination-out' : 'source-over';
  ctx.fillStyle = ctx.strokeStyle = 'white';
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.lineWidth = diameter;
  const from = points[0],
    to = points[points.length - 1];
  ctx.beginPath();
  if (tool === 'rectangle') ctx.fillRect(from.x, from.y, to.x - from.x, to.y - from.y);
  else {
    ctx.moveTo(from.x, from.y);
    for (const p of points) ctx.lineTo(p.x, p.y);
    if (tool === 'lasso') {
      ctx.closePath();
      ctx.fill();
    } else ctx.stroke();
  }
  ctx.restore();
}

/** Separable square morphology using a monotone deque, or a running box blur. */
export function maskFilter(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  radius: number,
  op: MaskAction,
) {
  const temp = new Uint8ClampedArray(width * height);
  const queue = new Int32Array(Math.max(width, height));
  function pass(
    input: Uint8ClampedArray,
    output: Uint8ClampedArray,
    rows: number,
    n: number,
    stride: number,
  ) {
    for (let i = 0; i < rows; i++) {
      const base = stride === 1 && n === width ? i * n : i;
      let start = 0,
        end = 0,
        sum = 0;
      for (let k = 0; k < n + radius; k++) {
        const last = k - 2 * radius - 1;
        if (k < n) {
          const value = input[base + k * stride];
          sum += value;
          while (
            start < end &&
            (op === 'grow'
              ? input[base + queue[end - 1] * stride] <= value
              : input[base + queue[end - 1] * stride] >= value)
          )
            end--;
          queue[end++] = k;
        }
        if (last >= 0) sum -= input[base + last * stride];
        if (start < end && queue[start] <= last) start++;
        if (k >= radius)
          output[base + (k - radius) * stride] =
            op === 'feather'
              ? sum / (Math.min(n, k + 1) - Math.max(0, last + 1))
              : input[base + queue[start] * stride];
      }
    }
  }
  pass(src, temp, height, width, 1);
  const result = new Uint8ClampedArray(width * height);
  pass(temp, result, width, height, width);
  return result;
}
export function adjustMask(mask: HTMLCanvasElement, radius: number, op: MaskAction) {
  const { width: w, height: h } = mask;
  const ctx = copy(mask);
  const img = ctx.getImageData(0, 0, w, h);
  const src = Uint8ClampedArray.from({ length: w * h }, (_, i) => img.data[i * 4 + 3]);
  const out = maskFilter(src, w, h, radius, op);
  for (let i = 0; i < out.length; i++) {
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = 255;
    img.data[i * 4 + 3] = out[i];
  }
  ctx.putImageData(img, 0, 0);
  return ctx.canvas;
}

/** Refine soft matte edges against nearby source colors, keeping transparent and solid regions fixed. */
export function refineHair(
  source: Uint8ClampedArray,
  alpha: Uint8ClampedArray,
  w: number,
  h: number,
  strength: number,
) {
  const out = alpha.slice();
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = 4 * (y * w + x);
      const a = alpha[i + 3];
      if (a === 0 || a === 255) continue;
      let weighted = 0,
        total = 0;
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) {
          if (x + dx < 0 || y + dy < 0 || x + dx >= w || y + dy >= h) continue;
          const j = i + 4 * (dy * w + dx);
          const dist =
            (source[i] - source[j]) ** 2 +
            (source[i + 1] - source[j + 1]) ** 2 +
            (source[i + 2] - source[j + 2]) ** 2;
          const weight = 1 / (1 + dist / 1600 + 0.2 * (dx * dx + dy * dy));
          weighted += alpha[j + 3] * weight;
          total += weight;
        }
      out[i + 3] = a + (weighted / total - a) * strength;
    }
  return out;
}
