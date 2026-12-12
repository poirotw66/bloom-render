import { renderImage, type ImageEngineOptions, type ProcessedImage } from './imageEngineCore';
export type { ImageEngineOptions, ProcessedImage } from './imageEngineCore';

async function runWorker(
  source: Blob,
  options: ImageEngineOptions,
): Promise<ProcessedImage | null> {
  if (
    typeof Worker === 'undefined' ||
    typeof OffscreenCanvas === 'undefined' ||
    typeof createImageBitmap === 'undefined'
  )
    return null;
  const { signal, ...settings } = options;
  let worker: Worker | undefined;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  let cancel: (() => void) | undefined;
  try {
    const current = (worker = new Worker(new URL('./imageEngine.worker.ts', import.meta.url), {
      type: 'module',
    }));
    return await new Promise<ProcessedImage | null>((resolve) => {
      cancel = () => resolve(null);
      timeout = setTimeout(cancel, 60_000);
      signal?.addEventListener('abort', cancel, { once: true });
      current.onmessage = ({ data }: MessageEvent<ProcessedImage | null>) => resolve(data);
      current.onmessageerror = cancel;
      current.onerror = (event) => {
        event.preventDefault();
        resolve(null);
      };
      // Blob is immutable and structured-cloned without duplicating its bytes.
      current.postMessage({ source, options: settings });
    });
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
    if (cancel) signal?.removeEventListener('abort', cancel);
    worker?.terminate();
  }
}

async function run(source: Blob, options: ImageEngineOptions): Promise<ProcessedImage> {
  const { signal } = options;
  signal?.throwIfAborted();
  const result = await runWorker(source, options);
  signal?.throwIfAborted();
  if (result) return result;
  const url = URL.createObjectURL(source);
  const image = new Image();
  try {
    image.src = url;
    await image.decode();
    signal?.throwIfAborted();
    return await renderImage(image, options, false);
  } finally {
    image.removeAttribute('src');
    URL.revokeObjectURL(url);
  }
}

// Serialize full-resolution decodes. A queued cancellation rejects immediately
// and never starts a decoder. Workers are short-lived to release native memory.
let tail = Promise.resolve();
const pending = new Set<AbortController>();
export function processImage(
  source: Blob,
  options: ImageEngineOptions = {},
): Promise<ProcessedImage> {
  const controller = new AbortController();
  const { signal } = controller;
  const abort = () => controller.abort(options.signal?.reason);
  if (options.signal?.aborted) return Promise.reject(options.signal.reason);
  options.signal?.addEventListener('abort', abort, { once: true });
  pending.add(controller);
  return new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    tail = tail.then(async () => {
      try {
        resolve(await run(source, { ...options, signal }));
      } catch (error) {
        reject(error);
      } finally {
        options.signal?.removeEventListener('abort', abort);
        pending.delete(controller);
      }
    });
  });
}

export function cancelImageJobs() {
  for (const controller of pending) controller.abort();
}
