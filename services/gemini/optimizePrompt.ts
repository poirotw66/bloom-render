/**
 * @license
 * SPDX-License-Identifier: MIT
 *
 * Prompt optimization for image generation.
 * Gemini-only (text output). OpenRouter Images API has no text planning endpoint.
 */

import { logger } from '../../utils/logger';
import { getClient, getModel } from './client';
import { createI18nError, fileToPartAuto, type ServiceSettings } from './shared';
import { withRetryAndTimeout } from '../retry';

/**
 * Uses Gemini (text mode) to optimize a user's short prompt into a detailed image generation prompt.
 * Throws `error.optimize_prompt_gemini_only` when the selected provider is not Gemini.
 */
export const generateOptimizedPrompt = async (
  userText: string,
  referenceImage?: File,
  settings?: ServiceSettings,
  purpose: 'travel' | 'creative' = 'travel',
): Promise<string> => {
  if (settings?.provider && settings.provider !== 'gemini') {
    throw createI18nError('error.optimize_prompt_gemini_only');
  }

  logger.debug('Optimizing prompt for:', userText, referenceImage ? '(with image)' : '(text only)');
  const modelName = getModel(settings);

  const instructions = `You are an expert prompt engineer for AI image generation.
Task: Create a detailed, high-quality image generation prompt based on the user's input.
User Input: "${userText}"
${referenceImage ? 'Reference Image: I have attached an image. Extract its key visual elements (lighting, style, atmosphere, location details) and incorporate them into the text prompt.' : ''}

Requirements:
1. Expansion: Expand the short description into a full scene description.
2. Lighting & Atmosphere: Add specific details about lighting (e.g., golden hour, cinematic lighting) and atmosphere.
3. ${purpose === 'travel' ? 'Photorealism: Ensure the prompt targets a realistic travel photo style.' : 'Respect the original style, subject, language, lens and composition. Keep any exclusions and identity constraints.'}
4. Output: Return ONLY the optimized prompt text. Do not add explanations.`;

  const parts: Array<{ inlineData?: { mimeType: string; data: string } } | { text: string }> = [];

  if (referenceImage) {
    parts.push(await fileToPartAuto(referenceImage));
  }
  parts.push({ text: instructions });

  try {
    return await withRetryAndTimeout(
      async (signal) => {
        const ai = await getClient(settings);
        const response = await ai.models.generateContent({
          model: modelName,
          contents: { parts },
          config: { abortSignal: signal },
        });

        const optimizedText = response.text?.trim();
        if (!optimizedText) throw new Error('No text returned from optimization');
        return optimizedText;
      },
      { signal: settings?.abortSignal },
    );
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('error.')) throw e;
    logger.warn('Prompt optimization failed, executing fallback.', e);
    return userText;
  }
};
