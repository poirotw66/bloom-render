/**
 * @license
 * SPDX-License-Identifier: MIT
 *
 * Feature capability checks for image providers.
 */

import {
  modelsForProvider,
  modelSupportsMultiResolution,
  OPENROUTER_MODEL_RESOLUTIONS,
  type ImageResolution,
} from './models';
import { providerSupportsNativeMask, type ImageProviderId } from './types';

/** Max reference images accepted for multi-person viral synthesis. */
export const MULTI_PERSON_PROVIDER_MAX = 4;

/**
 * Whether the provider can accept multiple reference portraits in one call.
 * Gemini, OpenRouter, and demo all map the full `images[]` array today.
 */
export function providerSupportsMultiReference(
  id: ImageProviderId | string | undefined | null,
): boolean {
  return id === 'gemini' || id === 'openrouter' || id === 'openai' || id === 'demo';
}

export function multiReferenceLimit(
  id: ImageProviderId | string | undefined | null,
): number | null {
  if (!providerSupportsMultiReference(id)) return null;
  return MULTI_PERSON_PROVIDER_MAX;
}

/** Capabilities exercised by our adapters. Keep provider-specific limits out of the UI. */
export function providerCapabilities(provider: ImageProviderId, model: string) {
  const demo = provider === 'demo';
  const supported = modelsForProvider(provider).includes(model);
  const resolutions: readonly ImageResolution[] = !supported
    ? []
    : (OPENROUTER_MODEL_RESOLUTIONS[model] ??
      (modelSupportsMultiResolution(model) ? ['1K', '2K', '4K'] : ['1K']));
  return {
    provider,
    model,
    supported,
    resolutions,
    maxReferences: demo ? 0 : 16,
    reportsCost: provider === 'openrouter',
    nativeMask: providerSupportsNativeMask(provider),
    nativeNegativePrompt: false,
    textPlanning: provider === 'gemini',
    // GPT Image 1.5 maps any requested ratio into a fixed orientation bucket.
    aspectMode: demo ? 'sample' : model === 'gpt-image-1.5' ? 'orientation' : 'ratio',
  } as const;
}
