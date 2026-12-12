/** A 3D .cube has red as its innermost index. All samples are normalized RGB. */
export function parseCube(source: string, name: string) {
  if (source.length > 12_000_000) throw Error('LUT');
  let size = 0;
  let low = [0, 0, 0],
    high = [1, 1, 1];
  const samples: number[] = [];
  for (const raw of source.split(/\r?\n/)) {
    const line = raw.split('#')[0].trim();
    if (!line || line.startsWith('TITLE ')) continue;
    const cols = line.split(/\s+/);
    if (cols[0] === 'LUT_3D_SIZE') {
      if (size || cols.length !== 2) throw Error('LUT');
      size = Number(cols[1]);
      if (!Number.isInteger(size) || size < 2 || size > 65) throw Error('LUT');
      continue;
    }
    const domain = ['DOMAIN_MIN', 'DOMAIN_MAX'].includes(cols[0]);
    const rgb = (domain ? cols.slice(1) : cols).map(Number);
    if (rgb.length !== 3 || !rgb.every(Number.isFinite)) throw Error('LUT');
    if (cols[0] === 'DOMAIN_MIN') low = rgb;
    else if (cols[0] === 'DOMAIN_MAX') high = rgb;
    else {
      if (samples.length >= size ** 3 * 3) throw Error('LUT');
      samples.push(...rgb);
    }
  }
  if (!size || samples.length !== size ** 3 * 3 || high.some((v, i) => v <= low[i]))
    throw Error('LUT');
  return { source, name, size, low, high, table: Float32Array.from(samples) };
}
export type LUT = ReturnType<typeof parseCube>;
export const defaults = {
  shadows: 64,
  midtones: 128,
  highlights: 192,
  black: 0,
  white: 255,
  gamma: 100,
  hue: 0,
  saturation: 0,
  lightness: 0,
  warmth: 0,
  tint: 0,
  mix: 100,
};
export type ColorValues = typeof defaults;
export const clamp = (x: number, low = 0, high = 1) => Math.min(high, Math.max(low, x));

function channel(c: number, lut: LUT, x: number, y: number, z: number) {
  const { size: n, table } = lut;
  const x0 = Math.min(n - 2, Math.floor(x)),
    y0 = Math.min(n - 2, Math.floor(y)),
    z0 = Math.min(n - 2, Math.floor(z));
  const dx = x - x0,
    dy = y - y0,
    dz = z - z0;
  const i = c + 3 * (x0 + n * (y0 + n * z0));
  const red = (j: number) => table[j] + dx * (table[j + 3] - table[j]);
  const green = (j: number) => red(j) * (1 - dy) + dy * red(j + 3 * n);
  return green(i) * (1 - dz) + dz * green(i + 3 * n * n);
}
function hslChannel(h: number, s: number, l: number, n: number) {
  const k = (n + h * 12) % 12;
  return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
}
export function grade(data: Uint8ClampedArray, a: ColorValues, lut?: LUT) {
  const points = [0, a.shadows, a.midtones, a.highlights, 255];
  const tone = Float32Array.from({ length: 256 }, (_, v) => {
    const u = 255 * clamp((v - a.black) / (a.white - a.black)) ** (100 / a.gamma);
    const k = Math.floor(u / 64);
    return (points[k] + ((points[k + 1] - points[k]) * (u - 64 * k)) / (k === 3 ? 63 : 64)) / 255;
  });
  const domain = (v: number, i: number) =>
    lut ? clamp((v - lut.low[i]) / (lut.high[i] - lut.low[i])) * (lut.size - 1) : 0;
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) continue;
    let r = clamp(tone[data[i]] + a.warmth / 400),
      g = clamp(tone[data[i + 1]] - a.tint / 400),
      b = clamp(tone[data[i + 2]] - a.warmth / 400);
    if (a.hue || a.saturation || a.lightness) {
      const max = Math.max(r, g, b),
        min = Math.min(r, g, b),
        d = max - min;
      const light = (max + min) / 2;
      const h0 =
        d === 0 ? 0 : max === r ? (g - b) / d : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
      const h = (h0 / 6 + a.hue / 360 + 2) % 1;
      const s = d === 0 ? 0 : clamp((d / (1 - Math.abs(2 * light - 1))) * (1 + a.saturation / 100));
      const l = clamp(light + a.lightness / 100);
      r = hslChannel(h, s, l, 0);
      g = hslChannel(h, s, l, 8);
      b = hslChannel(h, s, l, 4);
    }
    if (lut && a.mix) {
      const x = domain(r, 0),
        y = domain(g, 1),
        z = domain(b, 2);
      const mix = a.mix / 100;
      r += (channel(0, lut, x, y, z) - r) * mix;
      g += (channel(1, lut, x, y, z) - g) * mix;
      b += (channel(2, lut, x, y, z) - b) * mix;
    }
    data[i] = 255 * r;
    data[i + 1] = 255 * g;
    data[i + 2] = 255 * b;
  }
}
