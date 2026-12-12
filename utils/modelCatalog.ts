import {
  modelsForProvider,
  isOpenAIModel,
  isOpenRouterModel,
} from '../services/imageProviders/models';
import { providerCapabilities } from '../services/imageProviders/capabilities';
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
  return providerCapabilities(providerOf(model), model).resolutions;
}
