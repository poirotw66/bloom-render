import { startActivity } from './useTaskActivity';
import { useCallback, useRef, useState } from 'react';
import { useGenerationAttempt, type GenerationAttempt } from './useGenerationAttempt';
import { isAbortError } from '../utils/generationHelpers';

/** One foreground operation per tool. Guard commits even for non-abortable local models. */
export function useGenerationTask(label: string) {
  const attempts = useGenerationAttempt();
  const locked = useRef(false);
  const [loading, setLoading] = useState(false);
  const cancel = useCallback(() => {
    attempts.cancel();
    setLoading(false);
  }, [attempts]);
  const run = useCallback(
    async (
      execute: (attempt: GenerationAttempt) => Promise<void | false>,
      onError: (error: unknown) => void,
    ) => {
      if (locked.current) return;
      const attempt = attempts.begin();
      if (!attempt.isCurrent()) return;
      locked.current = true;
      attempt.onCleanup(() => {
        locked.current = false;
      });
      const job = startActivity(label, 1, cancel);
      attempt.onCleanup(() => {
        if (attempt.signal.aborted) job.cancel();
      });
      setLoading(true);
      try {
        const outcome = await execute(attempt);
        if (attempt.isCurrent()) job.finish(outcome === false ? 0 : 1);
      } catch (error) {
        if (attempt.isCurrent()) {
          if (isAbortError(error)) job.cancel();
          else {
            job.finish(0);
            onError(error);
          }
        }
      } finally {
        if (attempt.isCurrent()) setLoading(false);
        attempts.finish(attempt);
      }
    },
    [attempts, cancel, label],
  );
  return { loading, cancel, run };
}
