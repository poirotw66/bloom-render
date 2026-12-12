import { useGenerationTask } from '../../hooks/useGenerationTask';
import { useHistory } from '../../hooks/useHistory';
import { useLanguage } from '../../contexts/LanguageContext';
import { useSettings } from '../../contexts/SettingsContext';
import {
  generateEditedImage,
  generateFilteredImage,
  generateAdjustedImage,
} from '../../services/geminiService';
import { formatApiErrorMessage } from '../../services/gemini/shared';
import { dataURLtoFile } from '../../utils/fileUtils';
import { buildHistoryOptions } from '../../utils/historyOptions';

type Edit =
  | { tab: 'filters' | 'adjust'; prompt: string }
  | {
      tab: 'retouch';
      prompt: string;
      hotspot: { x: number; y: number } | null;
      exportMask?: () => Promise<File | null>;
      onSuccess: () => void;
    };

export function useEditorGeneration(
  image: File | null,
  viralTemplateId: string | undefined,
  commit: (image: File) => void,
  setError: (error: string | null) => void,
) {
  const { t } = useLanguage();
  const settings = useSettings();
  const { addToHistory } = useHistory({ writeOnly: true });
  const { run, loading, cancel } = useGenerationTask('history.type.editor');
  const apply = (edit: Edit) => {
    const context =
      edit.tab === 'filters' ? 'filter' : edit.tab === 'adjust' ? 'adjustment' : 'edit';
    if (!image) {
      setError(t('main.error_no_image_' + (edit.tab === 'adjust' ? 'adjust' : context)));
      return;
    }
    return run(
      async (attempt) => {
        setError(null);
        const service = settings.toServiceSettings(attempt.signal);
        const { prompt, tab } = edit;
        const options: Record<string, unknown> = { prompt, tab };
        let url: string;
        if (edit.tab === 'retouch') {
          const mask = await edit.exportMask?.();
          if (!attempt.isCurrent()) return;
          if (edit.exportMask && !mask) {
            setError(t('main.error_no_mask'));
            return false;
          }
          Object.assign(
            options,
            mask ? { retouchMode: 'brush' } : { retouchMode: 'point', hotspot: edit.hotspot },
          );
          url = await generateEditedImage(
            image,
            prompt,
            mask ? { mask } : { hotspot: edit.hotspot },
            service,
            { viralTemplateId },
          );
        } else {
          const generate = tab === 'filters' ? generateFilteredImage : generateAdjustedImage;
          url = await generate(image, prompt, service, { viralTemplateId });
        }
        if (!attempt.isCurrent()) return;
        const file = dataURLtoFile(url, tab + '-' + Date.now() + '.png');
        await addToHistory('editor', url, buildHistoryOptions('editor', settings, options), image);
        if (!attempt.isCurrent()) return;
        commit(file);
        if (edit.tab === 'retouch') edit.onSuccess();
      },
      (err) => setError(formatApiErrorMessage(err, t, context)),
    );
  };
  return { apply, loading, cancel };
}
