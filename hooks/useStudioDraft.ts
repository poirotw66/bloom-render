import { useEffect, useRef } from 'react';
import { allowsDrafts, removeDraft, saveDraft, type Draft } from '../utils/studioDrafts';
import type { HistoryReference } from '../types/tryOnRecipe';

export function useStudioDraft(
  type: string,
  options: Record<string, unknown>,
  files: File[],
  enabled = true,
  references?: HistoryReference[],
) {
  const timer = useRef<number | undefined>(undefined);
  const previous = useRef<Draft | null>(null);
  const pending = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (!enabled || !allowsDrafts()) return;
    const prev = previous.current;
    const draft = { id: 'auto:' + type, type, options, files, references, updated: Date.now() };
    previous.current = draft;
    if (!files.length && !references?.length && !options.prompt) {
      if (
        prev?.type === type &&
        (prev.files.length || prev.references?.length || prev.options.prompt)
      ) {
        clearTimeout(timer.current);
        pending.current = null;
        void removeDraft(draft.id).catch(() =>
          window.dispatchEvent(new Event('studio-draft-error')),
        );
      }
      return;
    }
    if (
      prev &&
      prev.type === type &&
      JSON.stringify(prev.options) === JSON.stringify(options) &&
      prev.files.length === files.length &&
      files.every((f, i) => f === prev.files[i]) &&
      references?.length === prev.references?.length &&
      (!references || references.every((r, i) => r.blob === prev.references?.[i]?.blob))
    )
      return;
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => pending.current?.(), 450);
    pending.current = () => {
      pending.current = null;
      if (allowsDrafts())
        void saveDraft(draft).catch(() => window.dispatchEvent(new Event('studio-draft-error')));
    };
  });
  useEffect(() => {
    const flush = () => pending.current?.();

    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      clearTimeout(timer.current);
      flush();
    };
  }, []);
}
