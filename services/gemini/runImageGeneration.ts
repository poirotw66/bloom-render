/**
 * Routes image generation through the ImageProvider abstraction.
 * Feature modules build prompts / file lists; this helper talks to Gemini or OpenRouter.
 */

import { validateImage } from '../../utils/imageValidation';
import { logger } from '../../utils/logger';
import { getImageProvider, type ImageProviderId, type ImagePart } from '../imageProviders';
import { fileToPartAuto, type ServiceSettings } from './shared';

export interface RunImageGenerationOptions {
  prompt: string;
  /** Per-output identifier. Different variations must use different ids. */
  requestId?: string;
  timeoutMs?: number;
  negativePrompt?: string;
  onCost?: (reportedUsd: number | undefined) => void;
  images?: File[];
  /** Binary edit mask (white = change). Forwarded only when the provider supports it. */
  mask?: File;
  settings?: ServiceSettings;
  aspectRatio?: string;
  imageSize?: '1K' | '2K' | '4K';
  /** Default true. Set false for editor edit/filter/adjust (legacy Gemini config). */
  includeImageConfig?: boolean;
  context?: string;
  /** Demo mode: use this viral template's thumbnail as the sample result. */
  viralTemplateId?: string;
}

async function filesToImageParts(files: File[], signal?: AbortSignal): Promise<ImagePart[]> {
  const parts: ImagePart[] = [];
  for (const file of files) {
    signal?.throwIfAborted();
    const check = await validateImage(file);
    if (!check.valid) throw new Error(check.errors[0]);
    signal?.throwIfAborted();
    const part = await fileToPartAuto(file);
    parts.push({
      mimeType: part.inlineData.mimeType,
      data: part.inlineData.data,
    });
  }
  return parts;
}

function resolveProvider(settings?: ServiceSettings): ImageProviderId {
  if (settings?.provider === 'openai') return 'openai';
  if (settings?.provider === 'openrouter') return 'openrouter';
  if (settings?.provider === 'demo') return 'demo';
  return 'gemini';
}

/**
 * Generate one image via the selected provider. Returns a data URL.
 */
const inFlight = new Map<
  string | RunImageGenerationOptions,
  { input: RunImageGenerationOptions; job: Promise<string> }
>();
function sameOutput(a: RunImageGenerationOptions, b: RunImageGenerationOptions) {
  return (
    a === b ||
    (a.prompt === b.prompt &&
      a.negativePrompt === b.negativePrompt &&
      a.settings?.apiKey === b.settings?.apiKey &&
      a.settings?.provider === b.settings?.provider &&
      a.settings?.model === b.settings?.model &&
      a.imageSize === b.imageSize &&
      a.aspectRatio === b.aspectRatio &&
      a.mask === b.mask &&
      a.includeImageConfig === b.includeImageConfig &&
      a.context === b.context &&
      a.viralTemplateId === b.viralTemplateId &&
      a.images?.length === b.images?.length &&
      (a.images ?? []).every((file, index) => b.images?.[index] === file))
  );
}
const completed = new Map<string, number>();

export function runImageGeneration(options: RunImageGenerationOptions): Promise<string> {
  const key = options.requestId || options;
  const active = inFlight.get(key);
  if (active)
    return sameOutput(active.input, options)
      ? active.job
      : Promise.reject(new Error('error.invalid_request'));
  const now = Date.now();
  for (const [id, expires] of completed) if (expires <= now) completed.delete(id);
  if (typeof key === 'string' && completed.has(key))
    return Promise.reject(new Error('error.invalid_request'));
  const job = generate(options).finally(() => {
    inFlight.delete(key);
    if (typeof key === 'string') completed.set(key, Date.now() + 300000);
  });
  inFlight.set(key, { input: options, job });
  return job;
}

async function generate(options: RunImageGenerationOptions): Promise<string> {
  const prompt = options.negativePrompt?.trim()
    ? options.prompt + '\nAvoid: ' + options.negativePrompt.trim()
    : options.prompt;
  const {
    images = [],
    mask,
    settings,
    aspectRatio,
    imageSize,
    includeImageConfig = true,
    context = 'generation',
    viralTemplateId,
  } = options;

  const providerId = resolveProvider(settings);
  const apiKey = settings?.apiKey?.trim() || '';
  const model = settings?.model || '';

  logger.debug(`runImageGeneration via ${providerId}`, {
    context,
    model,
    imageCount: images.length,
    hasMask: Boolean(mask),
    aspectRatio,
    imageSize,
    includeImageConfig,
    viralTemplateId,
  });

  if (providerId !== 'demo') {
    const { providerCapabilities } = await import('../imageProviders/capabilities');
    const caps = providerCapabilities(providerId, model);
    if (
      !caps.supported ||
      (imageSize && !caps.resolutions.includes(imageSize)) ||
      images.length > caps.maxReferences ||
      (mask && !caps.nativeMask) ||
      (options.timeoutMs !== undefined &&
        (!Number.isFinite(options.timeoutMs) ||
          options.timeoutMs < 1 ||
          options.timeoutMs > 600000))
    )
      throw new Error('error.invalid_request');
  }
  const imageParts = await filesToImageParts(images, settings?.abortSignal);
  const maskParts = mask ? await filesToImageParts([mask], settings?.abortSignal) : [];
  settings?.abortSignal?.throwIfAborted();
  const provider = getImageProvider(providerId);
  const resolvedModel = providerId === 'demo' ? model || 'demo-samples' : model;

  const { trackImageUsage } = await import('../../utils/imageUsage');
  settings?.abortSignal?.throwIfAborted();
  const result = await trackImageUsage(
    { provider: providerId, model: resolvedModel, tool: context },
    imageSize,
    () =>
      provider.generateImage({
        prompt,
        images: imageParts,
        mask: maskParts[0],
        model: resolvedModel,
        apiKey: providerId === 'demo' ? apiKey || 'demo' : apiKey,
        aspectRatio,
        imageSize,
        signal: settings?.abortSignal,
        timeoutMs: options.timeoutMs,
        rejectedOnly: true,
        includeImageConfig,
        context,
        viralTemplateId,
      }),
  );

  try {
    options.onCost?.(result.costUsd);
  } catch {
    /* Metrics cannot invalidate a paid result. */
  }
  return result.dataUrl;
}
