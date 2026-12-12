import {
  modelsForProvider,
  isOpenAIModel,
  isOpenRouterModel,
  OPENROUTER_MODEL_RESOLUTIONS,
  modelSupportsMultiResolution,
} from '../services/imageProviders/models';
import type { useSettings } from '../contexts/SettingsContext';

export const providers = ['gemini', 'openrouter', 'openai'] as const;
export const modelCatalog = providers.flatMap((provider) => modelsForProvider(provider));
export function providerOf(model: string) {
  return isOpenAIModel(model) ? 'openai' : isOpenRouterModel(model) ? 'openrouter' : 'gemini';
}
export function keyForModel(settings: ReturnType<typeof useSettings>, model: string) {
  return isOpenAIModel(model)
    ? settings.openAIApiKey
    : isOpenRouterModel(model)
      ? settings.openRouterApiKey
      : settings.apiKey;
}
export function resolutionsFor(model: string): readonly string[] {
  return (
    OPENROUTER_MODEL_RESOLUTIONS[model] ??
    (modelSupportsMultiResolution(model) ? ['1K', '2K', '4K'] : ['1K'])
  );
}
