import { useCallback, useEffect, useRef, useState } from 'react';
import { useLanguage } from '../contexts/LanguageContext';
import { validateImageUploadMessage } from '../utils/imageValidation';

/** Latest selection wins even when a previous image takes longer to decode. */
export function useImageInput(
  onValid: (file: File) => void,
  onError: (error: string | null) => void,
) {
  const { t } = useLanguage();
  const revision = useRef(0);
  const [validating, setValidating] = useState(false);
  useEffect(
    () => () => {
      revision.current++;
    },
    [],
  );
  const select = useCallback(
    async (file?: File) => {
      if (!file) return;
      const version = ++revision.current;
      setValidating(true);
      const message = await validateImageUploadMessage(file, t);
      if (version !== revision.current) return;
      setValidating(false);
      onError(message);
      if (!message) onValid(file);
    },
    [onValid, onError, t],
  );
  return { select, validating };
}

/** Serialize additions so a slower first drop cannot reorder a multi-photo composition. */
export function useImageBatchInput(
  onError: (message: string | null) => void,
  scope: string | boolean,
) {
  const { t } = useLanguage();
  const revision = useRef(0);
  const queue = useRef(Promise.resolve());
  const [pending, setPending] = useState(0);
  useEffect(() => {
    const active = revision.current;
    setPending(0);
    return () => {
      revision.current = active + 1;
      queue.current = Promise.resolve();
    };
  }, [scope]);
  const add = useCallback(
    (files: File[], accept: (files: File[]) => void) => {
      if (!files.length) return;
      const version = revision.current;
      setPending((n) => n + 1);
      queue.current = queue.current
        .then(async () => {
          for (const file of files) {
            if (version !== revision.current) return;
            const message = await validateImageUploadMessage(file, t);
            if (version !== revision.current) return;
            if (message) {
              onError(message);
              return;
            }
          }
          onError(null);
          accept(files);
        })
        .catch(() => {
          if (version === revision.current) onError(t('validation.error_invalid_image'));
        })
        .finally(() => {
          if (version === revision.current) setPending((n) => n - 1);
        });
    },
    [onError, t],
  );
  return { add, validating: pending > 0 };
}
