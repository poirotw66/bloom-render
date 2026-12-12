import { generateEditedImage } from '../../services/gemini/edit';
import type { ServiceSettings } from '../../services/gemini/shared';
import { dataURLtoFile } from '../../utils/fileUtils';
import { decodeImage, encode, layer, render, type Project } from './document';
import { refineHair, selectionSize, surface } from './masks';

export async function repaint(p: Project, prompt: string, service: ServiceSettings, name: string) {
  if (!p.selection) throw Error('selection');
  const image = render(p, 2048);
  const mask = surface(image.width, image.height);
  mask.fillStyle = 'black';
  mask.fillRect(0, 0, image.width, image.height);
  mask.drawImage(p.selection, 0, 0, image.width, image.height);
  const data = mask.getImageData(0, 0, image.width, image.height).data;
  if (!data.some((value, i) => i % 4 === 0 && value > 0)) throw Error('selection');
  const source = new File([await encode(image)], 'scene.png', { type: 'image/png' });
  const binary = new File([await encode(mask.canvas)], 'selection.png', { type: 'image/png' });
  const url = await generateEditedImage(source, prompt, { mask: binary }, service);
  const result = await decodeImage(dataURLtoFile(url, 'repaint.png'));
  // Clip even when the provider offers only a visual hint instead of native masks.
  const patch = layer(name, result, p.width, p.height);
  return { ...patch, w: p.width, h: p.height, mask: p.selection };
}

export async function cutout(
  source: HTMLCanvasElement,
  strength: number,
  onProgress: (value: number) => void,
) {
  const { removeBackground } = await import('../../services/localEnhance');
  const url = await removeBackground(await encode(source), (p) => onProgress(p.percent));
  const result = await decodeImage(dataURLtoFile(url, 'matte.png'));
  const [w, h] = selectionSize(source.width, source.height);
  const ctx = surface(w, h);
  ctx.drawImage(result, 0, 0, w, h);
  const pixels = ctx.getImageData(0, 0, w, h);
  if (strength) {
    const rgb = surface(w, h);
    rgb.drawImage(source, 0, 0, w, h);
    pixels.data.set(
      refineHair(rgb.getImageData(0, 0, w, h).data, pixels.data, w, h, strength / 100),
    );
  }
  for (let i = 0; i < pixels.data.length; i += 4)
    pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = 255;
  ctx.putImageData(pixels, 0, 0);
  return ctx.canvas;
}
