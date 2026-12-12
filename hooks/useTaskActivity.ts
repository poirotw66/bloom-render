import { useEffect, useRef, useSyncExternalStore } from 'react';
import type { GenerationRunState } from './useGenerationFailures';

type Job = {
  id: number;
  label: string;
  total: number;
  done: number;
  status: 'running' | 'complete' | 'partial' | 'failed' | 'cancelled';
  cancel?: () => void;
  retry?: () => void;
};
let jobs: Job[] = [];
let serial = 0;
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};
function publish(next: Job[]) {
  jobs = next.slice(0, 20);
  listeners.forEach((fn) => fn());
}
export const useTaskList = () => useSyncExternalStore(subscribe, () => jobs);

export function startActivity(label: string, total: number, cancel: () => void) {
  const id = ++serial;
  publish([{ id, label, total, done: 0, status: 'running', cancel }, ...jobs]);
  const patch = (change: Partial<Job>) =>
    publish(jobs.map((j) => (j.id === id ? { ...j, ...change } : j)));
  return {
    update(done: number) {
      patch({ done });
    },
    finish(done: number, retry?: () => void) {
      patch({
        done,
        status: done === total ? 'complete' : done ? 'partial' : 'failed',
        cancel: undefined,
        retry,
      });
    },
    cancel() {
      patch({ status: 'cancelled', cancel: undefined, retry: undefined });
    },
    detach() {
      patch({ retry: undefined, cancel: undefined });
    },
  };
}

// Keep actions only while the originating tool still owns its inputs.
export function useTaskActivity(
  label: string,
  run: GenerationRunState,
  cancel: () => void,
  retry: () => void,
) {
  const actions = useRef({ cancel, retry });
  const current = useRef<ReturnType<typeof startActivity> | null>(null);
  const running = useRef(false);
  useEffect(() => {
    actions.current = { cancel, retry };
  });
  const { isRunning, requestedCount, succeededCount, failures } = run;
  useEffect(() => {
    if (isRunning && !running.current) {
      current.current?.detach();
      current.current = startActivity(label, requestedCount, () => actions.current.cancel());
    } else if (isRunning) {
      current.current?.update(succeededCount);
    } else if (!isRunning && running.current) {
      if (!requestedCount) current.current?.cancel();
      else
        current.current?.finish(
          succeededCount,
          failures.length ? () => actions.current.retry() : undefined,
        );
    } else if (!requestedCount && current.current) {
      current.current.detach();
      current.current = null;
    }
    running.current = isRunning;
  }, [isRunning, requestedCount, succeededCount, failures, label]);
  useEffect(
    () => () => {
      if (running.current) current.current?.cancel();
      else current.current?.detach();
      current.current = null;
      running.current = false;
    },
    [],
  );
}

// Specialized workflows own their own controllers and may outlive their component.
export function trackControlledTask(
  label: string,
  total: number,
  signal: AbortSignal,
  cancel: () => void,
) {
  const job = startActivity(label, total, cancel);
  signal.addEventListener('abort', job.cancel, { once: true });
  return {
    update: (done: number) => {
      if (!signal.aborted) job.update(done);
    },
    finish: (done: number) => {
      signal.removeEventListener('abort', job.cancel);
      if (!signal.aborted) job.finish(done);
    },
  };
}
