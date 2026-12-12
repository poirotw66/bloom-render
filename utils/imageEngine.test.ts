import { afterEach, describe, expect, it, vi } from 'vitest';
import { imagePlan, adjustColors } from './imageEngineCore';
import { processImage, cancelImageJobs } from './imageEngine';

afterEach(() => {
  cancelImageJobs();
  vi.unstubAllGlobals();
});

describe('image engine', () => {
  it('preserves aspect ratio without upscaling and rejects unbounded output', () => {
    expect(imagePlan(4000, 2000, { maxWidth: 2048, maxHeight: 512 })).toMatchObject({
      width: 1024,
      height: 512,
    });
    expect(imagePlan(1, 1, { maxWidth: 100 })).toMatchObject({ width: 1, height: 1 });
    expect(() => imagePlan(10000, 10000, {})).toThrow('budget');
    expect(() => imagePlan(8, 8, { quality: NaN })).toThrow();
    expect(() => imagePlan(8, 8, { brightness: 2 })).toThrow();
  });
  it('applies normalized RGB transforms while preserving transparency', () => {
    const data = new Uint8ClampedArray([255, 0, 0, 125, 0, 255, 0, 0]);
    adjustColors(data, { brightness: 0, contrast: 1, saturation: 0 });
    expect(Array.from(data)).toEqual([54, 54, 54, 125, 182, 182, 182, 0]);
  });
  it('serializes worker jobs, skips cancelled tasks and releases the worker after completion', async () => {
    const sent = vi.fn();
    const terminate = vi.fn();
    const workers: MockWorker[] = [];
    class MockWorker {
      onmessage?: (data: unknown) => void;
      constructor() {
        workers.push(this);
      }
      postMessage = sent;
      terminate = terminate;
    }
    vi.stubGlobal('OffscreenCanvas', class {});
    vi.stubGlobal('createImageBitmap', vi.fn());
    vi.stubGlobal('Worker', MockWorker);
    const source = new Blob(['fixture']);
    const a = new AbortController(),
      b = new AbortController();
    const first = processImage(source, { signal: a.signal });
    const queued = processImage(source, { signal: b.signal });
    const last = processImage(source);
    await Promise.resolve();
    expect(sent).toHaveBeenCalledTimes(1);
    b.abort();
    await expect(queued).rejects.toMatchObject({ name: 'AbortError' });
    a.abort();
    await expect(first).rejects.toMatchObject({ name: 'AbortError' });
    await vi.waitFor(() => expect(sent).toHaveBeenCalledTimes(2));
    workers[1].onmessage?.({ data: { blob: source, width: 2, height: 2, backend: 'worker' } });
    await expect(last).resolves.toMatchObject({ blob: source, backend: 'worker' });
    expect(terminate).toHaveBeenCalledTimes(2);
  });
});
