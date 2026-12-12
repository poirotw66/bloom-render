import { renderImage, type ImageEngineOptions } from './imageEngineCore';

self.onmessage = async ({ data }: MessageEvent<{ source: Blob; options: ImageEngineOptions }>) => {
  let bitmap: ImageBitmap | undefined;
  try {
    bitmap = await createImageBitmap(data.source);
    const result = await renderImage(bitmap, data.options, true);
    self.postMessage(result);
  } catch {
    self.postMessage(null);
  } finally {
    bitmap?.close();
  }
};
