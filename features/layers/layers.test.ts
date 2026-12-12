import { describe, it, expect } from 'vitest';
import { blank, initial, change, serialize, deserialize, layer } from './document';
import { grade, defaults, parseCube } from './color';
import { maskFilter, refineHair } from './masks';

describe('layer project', () => {
  it('groups a slider drag and branches after undo', () => {
    const start = blank();
    const a = change(initial(start), blank(500), 'slide', 1);
    const b = change(a, blank(600), 'slide', 80);
    const c = change(b, blank(700), 'move', 81);
    expect(c.past).toHaveLength(2);
    const undo = change(c, 'undo');
    expect(undo.present.width).toBe(600);
    expect(change(undo, 'undo').present).toBe(start);
    expect(change(undo, 'redo').present.width).toBe(700);
    expect(change(undo, blank(800)).future).toEqual([]);
  });
  it('keeps independent editable text, color and blend settings', async () => {
    const p = blank(480, 720);
    p.layers.push({
      ...layer('Headline', null, 480, 720),
      angle: -25,
      blend: 'overlay',
      text: '你好\nWorld',
      shadow: 12,
      color: { ...defaults, hue: 45 },
    });
    const restored = await deserialize(serialize(p));
    expect(restored.layers[0]).toMatchObject({
      text: '你好\nWorld',
      angle: -25,
      blend: 'overlay',
      shadow: 12,
      color: { hue: 45 },
    });
  });
  it('rejects external assets, missing assets, unsafe sizes and unsupported formats', async () => {
    const p = JSON.parse(serialize(blank()));
    for (const patch of [
      { version: 2 },
      { files: ['https://invalid.example/photo'] },
      { selection: 7 },
      { width: 80000 },
      { layers: Array(25).fill({}) },
    ]) {
      await expect(deserialize(JSON.stringify({ ...p, ...patch }))).rejects.toThrow();
    }
  });
});
describe('3D color grading', () => {
  const cube =
    'TITLE "swap red and blue"\nLUT_3D_SIZE 2\n0 0 0\n0 0 1\n0 1 0\n0 1 1\n1 0 0\n1 0 1\n1 1 0\n1 1 1';
  it('interpolates .cube in RGB order and respects source alpha and intensity', () => {
    const lut = parseCube(cube, 'test');
    const data = Uint8ClampedArray.of(64, 87, 198, 126);
    grade(data, defaults, lut);
    expect([...data]).toEqual([198, 87, 64, 126]);
    grade(data, { ...defaults, mix: 50 }, lut);
    expect([...data]).toEqual([131, 87, 131, 126]);
  });
  it('rejects missing samples and degenerate domains', () => {
    expect(() => parseCube('LUT_3D_SIZE 4', 'bad')).toThrow();
    expect(() => parseCube('DOMAIN_MAX 0 1 1\n' + cube, 'bad')).toThrow();
  });
  it('rotates hue and applies the tone curve without touching transparent pixels', () => {
    const rgb = Uint8ClampedArray.of(255, 0, 0, 255, 255, 0, 0, 0);
    grade(rgb, { ...defaults, hue: 120 });
    expect([...rgb]).toEqual([0, 255, 0, 255, 255, 0, 0, 0]);
    const mid = Uint8ClampedArray.of(128, 128, 128, 255);
    grade(mid, { ...defaults, midtones: 190 });
    expect([...mid]).toEqual([190, 190, 190, 255]);
  });
});
describe('mask processing', () => {
  it('grows, contracts and feathers a single opaque pixel without changing the original', () => {
    const alpha = new Uint8ClampedArray(25);
    alpha[12] = 255;
    const grown = maskFilter(alpha, 5, 5, 1, 'grow');
    expect(grown.filter(Boolean)).toHaveLength(9);
    expect(maskFilter(grown, 5, 5, 1, 'shrink')).toEqual(alpha);
    expect(maskFilter(alpha, 5, 5, 1, 'feather')[12]).toBe(28);
    expect(alpha[12]).toBe(255);
  });
  it('refines ambiguous hair pixels by nearby colors, preserving fully opaque and clear areas', () => {
    const image = Uint8ClampedArray.of(255, 255, 255, 255, 0, 0, 0, 255, 0, 0, 0, 255);
    const matte = Uint8ClampedArray.of(0, 0, 0, 0, 0, 0, 0, 96, 0, 0, 0, 255);
    const refined = refineHair(image, matte, 3, 1, 1);
    expect(refined[3]).toBe(0);
    expect(refined[7]).toBeGreaterThan(96);
    expect(refined[11]).toBe(255);
  });
});
