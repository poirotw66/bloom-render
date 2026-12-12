export interface ImageEngineOptions {
  maxWidth?: number;
  maxHeight?: number;
  format?: 'png' | 'jpeg' | 'webp';
  quality?: number;
  brightness?: number;
  contrast?: number;
  saturation?: number;
  signal?: AbortSignal;
}

export interface ProcessedImage {
  blob: Blob;
  width: number;
  height: number;
  backend: 'webgpu' | 'worker' | 'canvas';
}

type ColorOptions = Required<Pick<ImageEngineOptions, 'brightness' | 'contrast' | 'saturation'>>;

export function imagePlan(width: number, height: number, options: ImageEngineOptions) {
  const {
    maxWidth = width,
    maxHeight = height,
    quality = 0.92,
    format = 'png',
    brightness = 0,
    contrast = 1,
    saturation = 1,
  } = options;
  if (
    ![width, height, maxWidth, maxHeight].every((v) => Number.isFinite(v) && v >= 1) ||
    ![brightness, contrast, saturation, quality].every(Number.isFinite) ||
    Math.abs(brightness) > 1 ||
    contrast < 0 ||
    contrast > 2 ||
    saturation < 0 ||
    saturation > 2 ||
    quality < 0 ||
    quality > 1 ||
    !['png', 'jpeg', 'webp'].includes(format)
  )
    throw RangeError('Invalid image options');
  const scale = Math.min(1, maxWidth / width, maxHeight / height);
  const w = Math.max(1, Math.round(width * scale)),
    h = Math.max(1, Math.round(height * scale));
  if (w * h > 64 * 1024 * 1024 || Math.max(w, h) > 32767)
    throw RangeError('Image exceeds canvas budget');
  return {
    width: w,
    height: h,
    quality,
    mime: 'image/' + format,
    brightness,
    contrast,
    saturation,
  };
}

// The same normalized RGB transform is used in the GPU shader. Never modify alpha.
export function adjustColors(
  pixels: Uint8ClampedArray,
  { brightness, contrast, saturation }: ColorOptions,
) {
  for (let i = 0; i < pixels.length; i += 4) {
    const y = 0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2];
    for (let c = i; c < i + 3; c++)
      pixels[c] = ((pixels[c] - y) * saturation + y - 127.5) * contrast + 127.5 + 255 * brightness;
  }
}

type Drawable = ImageBitmap | HTMLImageElement;
export async function renderImage(
  image: Drawable,
  options: ImageEngineOptions,
  worker: boolean,
): Promise<ProcessedImage> {
  const plan = imagePlan(image.width, image.height, options);
  const { width, height, mime, quality } = plan;
  const canvas = worker ? new OffscreenCanvas(width, height) : document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  try {
    const ctx = canvas.getContext('2d') as
      | CanvasRenderingContext2D
      | OffscreenCanvasRenderingContext2D
      | null;
    if (!ctx) throw Error('Canvas unavailable');
    if (mime === 'image/jpeg') {
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, width, height);
    }
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, 0, 0, width, height);
    if ('close' in image) image.close();
    let backend: ProcessedImage['backend'] = worker ? 'worker' : 'canvas';
    if (plan.brightness !== 0 || plan.contrast !== 1 || plan.saturation !== 1) {
      // Keep the readback and compute buffers bounded, even for panoramic photos.
      const rows = Math.max(1, Math.floor(1_048_576 / width));
      let gpu;
      if (worker && width * height >= 512 * 512 && navigator.gpu) {
        try {
          const { gpuColorFilter } = await import('./imageEngineGpu');
          gpu = await gpuColorFilter(plan);
        } catch {
          /* Adapter or shader unavailable. Continue on the worker. */
        }
      }
      try {
        for (let top = 0; top < height; top += rows) {
          options.signal?.throwIfAborted();
          const tile = ctx.getImageData(0, top, width, Math.min(rows, height - top));
          if (gpu) {
            try {
              await gpu.apply(tile.data);
              backend = 'webgpu';
            } catch {
              gpu.close();
              gpu = undefined;
              backend = 'worker';
              adjustColors(tile.data, plan);
            }
          } else adjustColors(tile.data, plan);
          ctx.putImageData(tile, 0, top);
          if (!worker && top + rows < height)
            await new Promise((resolve) => setTimeout(resolve, 0));
        }
      } finally {
        gpu?.close();
      }
    }
    options.signal?.throwIfAborted();
    const blob =
      'convertToBlob' in canvas
        ? await canvas.convertToBlob({ type: mime, quality })
        : await new Promise<Blob>((resolve, reject) =>
            canvas.toBlob(
              (value) => (value ? resolve(value) : reject(Error('Image encoding failed'))),
              mime,
              quality,
            ),
          );
    options.signal?.throwIfAborted();
    if (blob.type !== mime) throw Error('Unsupported image format: ' + mime);
    return { blob, width, height, backend };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}
