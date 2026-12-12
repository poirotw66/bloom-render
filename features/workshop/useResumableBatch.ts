import { useEffect, useRef, useState } from 'react';
import { useBatchProcessing } from '../../hooks/useBatchProcessing';
import { addToHistory } from '../../hooks/useHistory';
import { buildHistoryOptions } from '../../utils/historyOptions';
import { dataURLtoFile } from '../../utils/fileUtils';
import type { ServiceSettings } from '../../services/gemini/shared';
import { checkpoint, persistCheckpoint } from '../../utils/checkpoints';
import { instructions, runWorkflow, type Step } from './workflow';
interface Job {
  files: File[];
  steps: Step[];
  identity?: File;
  provider?: string;
  model?: string;
  stages: Record<number, { next: number; image: File }>;
}
type Result = { file: File; result: string; index: number; blob?: File };
export function useResumableBatch(
  files: File[],
  steps: Step[],
  identity: File | undefined,
  service: ServiceSettings,
  fail: (msg: string) => void,
  zh: boolean,
) {
  const batch = useBatchProcessing<number, Step[]>();
  const [job, setJob] = useState<Job>();
  const touched = useRef(false);
  const [saved, setSaved] = useState<Job>();
  const [results, show] = useState<Result[]>([]);

  useEffect(() => {
    let live = true;
    void checkpoint<Job>('workshop')
      .then((j) => {
        if (live && j && !touched.current) setSaved(j);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  const compatible =
    job &&
    job.files === files &&
    job.identity === identity &&
    JSON.stringify(job.steps) === JSON.stringify(steps) &&
    job.provider === service.provider &&
    job.model === service.model;
  const cache = compatible ? job.stages : {};
  const remaining = files.map((_, i) => i).filter((i) => cache[i]?.next !== steps.length);
  const paid = remaining.reduce(
    (n, i) => n + steps.slice(cache[i]?.next ?? 0).filter((s) => instructions[s.tool]).length,
    0,
  );
  const reset = () => {
    touched.current = true;
    setJob(undefined);
    batch.reset();
    setSaved(undefined);
    show([]);

    void persistCheckpoint('workshop', null);
  };
  function restore() {
    if (!saved) return;
    touched.current = true;
    setJob(saved);
    setSaved(undefined);

    show(
      saved.files.flatMap((file, index) => {
        const stage = saved.stages[index];
        return stage?.next === saved.steps.length
          ? [{ file, index, blob: stage.image, result: URL.createObjectURL(stage.image) }]
          : [];
      }),
    );
  }
  const urls = useRef(new Set<string>());
  useEffect(() => {
    const active = urls.current;
    for (const row of results) if (row.result.startsWith('blob:')) active.add(row.result);
    for (const url of active)
      if (!results.some((r) => r.result === url)) {
        URL.revokeObjectURL(url);
        active.delete(url);
      }
  }, [results]);
  useEffect(() => {
    const active = urls.current;
    return () => active.forEach((url) => URL.revokeObjectURL(url));
  }, []);
  function run(retry = false) {
    if (batch.isProcessing) return;
    let task: Job =
      retry && compatible
        ? job
        : { files, steps, identity, provider: service.provider, model: service.model, stages: {} };
    touched.current = true;
    setJob(task);
    setSaved(undefined);
    if (!retry) show([]);

    if (service.provider !== 'demo') void persistCheckpoint('workshop', task);
    void batch.processBatch(retry ? remaining : files.map((_, i) => i), {
      settings: service,
      options: steps,
      maxConcurrent: 1,
      generateApi: async (i, opts, ctx) => {
        let source = task.stages[i]?.image ?? files[i],
          result = '';
        for (let k = task.stages[i]?.next ?? 0; k < opts.length; k++) {
          ctx.abortSignal?.throwIfAborted();
          result = await runWorkflow(source, [opts[k]], ctx, identity);
          ctx.abortSignal?.throwIfAborted();
          source = dataURLtoFile(result, 'stage.png');
          task = { ...task, stages: { ...task.stages, [i]: { next: k + 1, image: source } } };
          setJob(task);
          if (service.provider !== 'demo') await persistCheckpoint('workshop', task);
        }
        return result;
      },
      onItemComplete: (i, result) => {
        show((old) =>
          [...old.filter((row) => row.index !== i), { file: files[i], index: i, result }].sort(
            (a, b) => a.index - b.index,
          ),
        );
        if (service.provider !== 'demo')
          void addToHistory(
            'workshop',
            result,
            buildHistoryOptions(
              'workshop',
              steps.some((s) => instructions[s.tool])
                ? service
                : { provider: 'local', model: 'Canvas' },
              { steps, batchIndex: i },
            ),
            files[i],
            identity ? [{ role: 'person', blob: identity, name: identity.name }] : undefined,
          ).catch(() => fail(zh ? '儲存失敗，請下載。' : 'Save failed. Download your results.'));
      },
      onComplete: () => {
        if (files.every((_, i) => task.stages[i]?.next === steps.length))
          void persistCheckpoint('workshop', null);
      },
    });
  }
  return {
    ...batch,
    results,
    reset,
    run,
    saved,
    restore,
    paid,
    canResume: compatible && remaining.length > 0,
    errors: batch.errors.map((r) => ({ ...r, file: files[r.file] })).filter((r) => r.file),
  };
}
