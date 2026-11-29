import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import {
  makeEvaluationPlan,
  reserveEvaluationJob,
  settleEvaluationJob,
  validateEvaluationReview,
} from './tryon-evaluation.mjs';
import { generateTryOnPrompt } from '../services/gemini/prompts/tryOn';
import { getMaterialPrompt } from '../constants/poseMetadata.mjs';
import { TRYON_MATERIALS } from '../constants/tryOnMaterials';
import {
  DEFAULT_TRYON_BACKGROUND,
  DEFAULT_TRYON_STYLE,
  TRYON_BACKGROUNDS,
  TRYON_STYLES,
} from '../constants/tryOn';

const temporary: string[] = [];
afterEach(() =>
  temporary.splice(0).forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })),
);
function plan() {
  return makeEvaluationPlan(TRYON_MATERIALS, generateTryOnPrompt, {
    recipeSettings: {
      background: DEFAULT_TRYON_BACKGROUND,
      style: DEFAULT_TRYON_STYLE,
      outputSize: '1K',
      aspectRatio: '1:1',
      quantity: 1,
      keepBackground: true,
      keepPose: false,
    },
    backgroundHint: TRYON_BACKGROUNDS.find((item) => item.id === DEFAULT_TRYON_BACKGROUND)!
      .promptHint,
    styleHint: TRYON_STYLES.find((item) => item.id === DEFAULT_TRYON_STYLE)!.promptHint,
  });
}
function fixture(approved = true) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bloom-evaluation-'));
  temporary.push(dir);
  const prepared = plan();
  fs.writeFileSync(path.join(dir, 'plan.json'), JSON.stringify(prepared));
  for (const job of [prepared.person, ...prepared.cases])
    fs.writeFileSync(path.join(dir, `${job.id}.txt`), job.prompt + '\n');
  const planSha256 = createHash('sha256')
    .update(fs.readFileSync(path.join(dir, 'plan.json')))
    .digest('hex');
  fs.writeFileSync(
    path.join(dir, 'approval.json'),
    JSON.stringify({ approved, planSha256, limitUsd: 3 }),
  );
  fs.writeFileSync(
    path.join(dir, 'budget.json'),
    JSON.stringify({ estimatedSpentUsd: 0, inFlight: null, runs: [] }),
  );
  return dir;
}
describe('real try-on evaluation controls', () => {
  it('uses application pose representation, style hint and exact reference order for six single-person cases', () => {
    const result = plan();
    expect(result.cases).toHaveLength(6);
    const depth = result.cases.find((item: { id: string }) => item.id === 'floral-walking')!;
    const pose = TRYON_MATERIALS.find((item) => item.id === depth.materialIds[1])!;
    expect(depth.inputOrder).toEqual(['synthetic-person', depth.materialIds[0], pose.id]);
    expect(depth.prompt).toContain(getMaterialPrompt(pose));
    expect(depth.prompt).toContain(
      TRYON_STYLES.find((item) => item.id === DEFAULT_TRYON_STYLE)!.promptHint,
    );
    expect(result.person.inputImages).toBe(0);
    expect(result.person.synthetic).toBe(true);
    expect(result.state).toBe('awaiting-budget-approval');
  });
  it('refuses unapproved calls and refuses an approval for a different plan', () => {
    expect(() => reserveEvaluationJob(fixture(false), 'synthetic-person')).toThrow(
      'Explicit approval',
    );
    const dir = fixture();
    fs.appendFileSync(path.join(dir, 'plan.json'), '\n');
    expect(() => reserveEvaluationJob(dir, 'synthetic-person')).toThrow('Explicit approval');
  });
  it('reserves worst-case retries, refuses concurrent calls and accounts failed attempts without a retry loop', () => {
    const dir = fixture();
    const run = reserveEvaluationJob(dir, 'synthetic-person');
    expect(run.reservedUsd).toBe(0.75);
    expect(() => reserveEvaluationJob(dir, 'synthetic-person')).toThrow('Settle');
    fs.writeFileSync(
      path.join(dir, 'synthetic-person.log'),
      'Retrying request to /images/generations\nRetrying request to /images/generations\n',
    );
    expect(settleEvaluationJob(dir, 'synthetic-person', 1).estimatedUsd).toBe(0.75);
    expect(() => reserveEvaluationJob(dir, 'synthetic-person')).toThrow('Run ID exists');
  });
  it('rejects changed CLI prompt files before reservation and settlement', () => {
    const dir = fixture();
    fs.writeFileSync(path.join(dir, 'synthetic-person.txt'), 'Changed prompt\n');
    expect(() => reserveEvaluationJob(dir, 'synthetic-person')).toThrow('Actual CLI prompt');
    fs.writeFileSync(path.join(dir, 'synthetic-person.txt'), plan().person.prompt + '\n');
    reserveEvaluationJob(dir, 'synthetic-person');
    fs.writeFileSync(path.join(dir, 'synthetic-person.txt'), 'Changed after reservation\n');
    fs.writeFileSync(
      path.join(dir, 'synthetic-person.log'),
      'HTTP Request: POST https://api.openai.com/v1/images/generations',
    );
    expect(() => settleEvaluationJob(dir, 'synthetic-person', 1)).toThrow('Actual CLI prompt');
  });
  it('stops when the remaining allowance cannot cover SDK retries', () => {
    const dir = fixture();
    fs.writeFileSync(
      path.join(dir, 'budget.json'),
      JSON.stringify({ estimatedSpentUsd: 2.5, inFlight: null, runs: [] }),
    );
    expect(() => reserveEvaluationJob(dir, 'synthetic-person')).toThrow('Budget');
  });
  it('requires observed scores and prevents failed outputs from publication', () => {
    const p = plan();
    const review = {
      reviewer: 'Reviewer',
      reviewedAt: '2026-11-28T15:00:00Z',
      person: { synthetic: true, status: 'passed', notes: 'Fictional adult, full body visible' },
      cases: p.cases.map((item: { id: string }) => ({
        id: item.id,
        status: 'failed',
        publication: 'local-only',
        personConsistency: { score: 2, notes: 'Same face' },
        garmentFidelity: { score: 1, notes: 'Missing accessory' },
        poseCompliance: { score: 2, notes: 'Leg placement follows input' },
        artifacts: { score: 2, notes: 'No visible anatomy issue' },
      })),
    };
    expect(() => validateEvaluationReview(p, review)).not.toThrow();
    review.cases[0].publication = 'approved';
    expect(() => validateEvaluationReview(p, review)).toThrow('Failed outputs');
    review.cases[0].status = 'passed';
    expect(() => validateEvaluationReview(p, review)).toThrow('four criteria');
  });
});
