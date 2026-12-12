// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { runImageGeneration } from './runImageGeneration';
import { DEFAULT_OPENAI_MODEL } from '../imageProviders/models';
import { withRetryAndTimeout, attachHttpMeta } from '../retry';

const settings = { provider: 'openai', model: DEFAULT_OPENAI_MODEL, apiKey: 'mock-only' } as const;
const input = { settings, prompt: 'test' };
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  localStorage.clear();
});
describe('generation dispatch safety', () => {
  it('joins an active output, declines a repeated id and still allows independent variations', async () => {
    const post = vi.fn(
      async () => new Response(JSON.stringify({ data: [{ b64_json: 'AAAA' }] }), { status: 200 }),
    );
    vi.stubGlobal('fetch', post);
    const options = { ...input, requestId: 'test-request', negativePrompt: 'lettering' };
    const active = runImageGeneration(options);
    const duplicate = runImageGeneration({ ...options });
    await expect(runImageGeneration({ ...options, prompt: 'conflict' })).rejects.toThrow(
      'error.invalid_request',
    );
    const [a, b] = await Promise.all([active, duplicate]);
    expect(a).toBe(b);
    expect(post).toHaveBeenCalledOnce();
    await expect(runImageGeneration(options)).rejects.toThrow('error.invalid_request');
    await runImageGeneration({ ...input, requestId: 'other-variation' });
    expect(post).toHaveBeenCalledTimes(2);
  });
  it('declines unsupported parameters before posting', async () => {
    const post = vi.fn();
    vi.stubGlobal('fetch', post);
    await expect(
      runImageGeneration({
        ...input,
        settings: { ...settings, model: 'gpt-image-1.5' },
        imageSize: '4K',
      }),
    ).rejects.toThrow('error.invalid_request');
    expect(post).not.toHaveBeenCalled();
  });
  it('does not resend paid operations on lost connections or server errors', async () => {
    const post = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(new Response('{}', { status: 503 }));
    vi.stubGlobal('fetch', post);
    await expect(runImageGeneration({ ...input })).rejects.toThrow('error.network_error');
    await expect(runImageGeneration({ ...input })).rejects.toThrow('error.openai_failed');
    expect(post).toHaveBeenCalledTimes(2);
  });
  it('times out even when the operation ignores cancellation and honors explicit 429 rejections', async () => {
    vi.useFakeTimers();
    const stalled = vi.fn(() => new Promise(() => {}));
    const assertion = expect(
      withRetryAndTimeout(stalled, { timeoutMs: 250, rejectedOnly: true }),
    ).rejects.toThrow('error.request_timeout');
    await vi.advanceTimersByTimeAsync(250);
    await assertion;
    expect(stalled).toHaveBeenCalledOnce();
    const rate = vi
      .fn()
      .mockRejectedValueOnce(attachHttpMeta(new Error('rate limit'), 429, '2'))
      .mockResolvedValueOnce('ok');
    const next = withRetryAndTimeout(rate, { rejectedOnly: true });
    await vi.advanceTimersByTimeAsync(2000);
    await expect(next).resolves.toBe('ok');
  });
});
