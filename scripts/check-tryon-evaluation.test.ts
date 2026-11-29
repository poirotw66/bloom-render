import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { checkTryOnEvaluation } from './check-tryon-evaluation.mjs';
const temporary: string[] = [];
afterEach(() =>
  temporary.splice(0).forEach((root) => fs.rmSync(root, { recursive: true, force: true })),
);
const sha = (bytes: Buffer | string) => createHash('sha256').update(bytes).digest('hex');
function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bloom-public-eval-'));
  temporary.push(root);
  const put = (file: string, data: Buffer | string) => {
    const target = path.join(root, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, data);
  };
  const header = Buffer.alloc(24);
  Buffer.from('89504e470d0a1a0a', 'hex').copy(header);
  header.writeUInt32BE(1024, 16);
  header.writeUInt32BE(1024, 20);
  const prefix = 'examples/tryon-evaluation-fixture/';
  const materials = [
    { id: 'clothes', role: 'clothing', image: 'images/clothes.webp' },
    { id: 'pose', role: 'pose', image: 'images/pose.png' },
  ];
  put('constants/tryOnMaterials.json', JSON.stringify(materials));
  const dimension = { score: 2, notes: 'Unit-test observation, not a public case.' };
  const manifest = {
    v: 1,
    kind: 'synthetic-tryon-evaluation',
    model: 'gpt-image-2.6-sunburst',
    settings: { size: '1024x1024', quality: 'auto', n: 1, outputFormat: 'png' },
    person: {
      synthetic: true,
      image: prefix + 'synthetic-person.png',
      sha256: sha(header),
      prompt: 'Entirely fictional adult',
    },
    cases: [
      {
        id: 'sample',
        title: 'Fixture',
        titleZh: '測試資料',
        materialIds: ['clothes', 'pose'],
        references: materials.map((item) => ({ ...item, sha256: sha(item.id) })),
        output: { image: prefix + 'sample.png', sha256: sha(header) },
        prompt: 'Actual prompt fixture',
        review: {
          status: 'passed',
          publication: 'approved',
          reviewer: 'Unit fixture',
          reviewedAt: '2026-11-28T00:00:00Z',
          personConsistency: dimension,
          garmentFidelity: dimension,
          poseCompliance: dimension,
          artifacts: dimension,
        },
      },
    ],
  };
  for (const folder of ['public', 'dist']) {
    for (const item of materials) put(`${folder}/${item.image}`, item.id);
    put(`${folder}/${manifest.person.image}`, header);
    put(`${folder}/${manifest.cases[0].output.image}`, header);
    put(`${folder}/${prefix}manifest.json`, JSON.stringify(manifest));
  }
  const registry = [{ manifest: prefix + 'manifest.json', sha256: sha(JSON.stringify(manifest)) }];
  return { root, registry, manifest, put };
}
describe('reviewed public try-on provenance', () => {
  it('checks registered source and built copies against exact manifest, output and reference hashes', () => {
    const f = fixture();
    expect(checkTryOnEvaluation(f.root, f.registry).cases).toBe(1);
    expect(checkTryOnEvaluation(f.root, f.registry, true).errors).toEqual([]);
    f.put('dist/' + f.manifest.cases[0].output.image, Buffer.from('changed output'));
    expect(checkTryOnEvaluation(f.root, f.registry, true).errors.join('\n')).toContain(
      'output bytes',
    );
    expect(checkTryOnEvaluation(f.root, f.registry).errors).toEqual([]);
    f.put('public/images/clothes.webp', 'changed reference');
    expect(checkTryOnEvaluation(f.root, f.registry).errors.join('\n')).toContain('Reference bytes');
  });
  it('rejects changed review records even if image bytes stay identical', () => {
    const f = fixture();
    f.manifest.cases[0].review.publication = 'local-only';
    f.put('public/' + f.registry[0].manifest, JSON.stringify(f.manifest));
    expect(checkTryOnEvaluation(f.root, f.registry).errors.join('\n')).toContain('Manifest hash');
    f.registry[0].sha256 = sha(JSON.stringify(f.manifest));
    expect(checkTryOnEvaluation(f.root, f.registry).errors.join('\n')).toContain(
      'Unapproved public case',
    );
  });
});
