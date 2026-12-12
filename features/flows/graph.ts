import { step, parseSteps, formats, type Step } from '../workshop/workflow';
export type Node = { parent: number; step: Step };
export type Outputs = Record<number, File>;
export interface Project {
  nodes: Node[];
  source?: File;
  outputs: Outputs;
  reference?: File;
}
const sizes = Object.keys(formats) as Step['format'][];
export function template(product = false): Node[] {
  const start: Node[] = product
    ? [
        { parent: -1, step: step('cutout') },
        { parent: 0, step: step('product') },
      ]
    : [];
  const base = start.length;
  return [
    ...start,
    { parent: base - 1, step: step('color') },
    ...[1, 2, 3].map((i) => ({ parent: base, step: { ...step('crop'), format: sizes[i] } })),
  ];
}
export function parseGraph(data: unknown): Node[] {
  if (!Array.isArray(data) || !data.length || data.length > 20) throw Error('Invalid workflow');
  return data.map(({ parent, step }, i) => {
    if (!Number.isInteger(parent) || parent < -1 || parent >= i) throw Error('Invalid connection');
    return { parent, step: parseSteps([step])[0] };
  });
}
export function pathTo(nodes: Node[], id: number) {
  const path: number[] = [];
  while (id >= 0) {
    path.unshift(id);
    id = nodes[id].parent;
  }
  return path;
}
export function invalidate(nodes: Node[], outputs: Outputs, id: number) {
  const next = { ...outputs };
  nodes.forEach((_, i) => {
    if (pathTo(nodes, i).includes(id)) delete next[i];
  });
  return next;
}
export async function execute(
  nodes: Node[],
  outputs: Outputs,
  ids: number[],
  evaluate: (id: number, parent?: File) => Promise<File>,
  update: (id: number, value: File) => void,
  signal: AbortSignal,
) {
  const pending = new Set(ids.filter((i) => !outputs[i]));
  const errors = new Map<number, unknown>();
  while (pending.size) {
    signal.throwIfAborted();
    const ready = [...pending]
      .filter((i) => nodes[i].parent === -1 || outputs[nodes[i].parent])
      .slice(0, 2);
    if (!ready.length) break;
    await Promise.all(
      ready.map(async (i) => {
        pending.delete(i);
        try {
          const file = await evaluate(i, outputs[nodes[i].parent]);
          signal.throwIfAborted();
          outputs[i] = file;
          update(i, file);
        } catch (error) {
          errors.set(i, error);
        }
      }),
    );
  }
  return errors;
}
