import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { getMaterialPrompt } from '../constants/poseMetadata.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const EVALUATION_CASES = [
  ['spring-layers', 'Spring layers', '春季外套與短裙', 'outfit-spr-0001', 'pose-full-single-p018'],
  [
    'summer-walking',
    'Summer trousers in motion',
    '夏季褲裝與走姿',
    'outfit-sum-0001',
    'walking-study-three-quarter-lineart',
  ],
  [
    'autumn-seated',
    'Seated autumn outfit',
    '秋季坐姿穿搭',
    'outfit-aut-0001',
    'pose-full-single-p006',
  ],
  ['winter-layers', 'Winter layers', '冬季多層穿搭', 'outfit-win-0001', 'pose-full-single-p017'],
  [
    'floral-walking',
    'Floral dress in motion',
    '花卉洋裝與走姿',
    'outfit-sum-0105',
    'walking-study-front-depth',
  ],
  [
    'frill-squatting',
    'Frill dress while squatting',
    '荷葉邊洋裝與蹲姿',
    'outfit-sum-0083',
    'pose-full-single-p061',
  ],
];
export const REVIEW_DIMENSIONS = [
  'personConsistency',
  'garmentFidelity',
  'poseCompliance',
  'artifacts',
];
export const SYNTHETIC_PERSON_PROMPT =
  'Create one original photorealistic full-body studio photograph of a fictional adult woman aged about 30, with medium brown skin, an oval face, dark brown eyes and short curly dark hair. She is wearing a plain opaque neutral gray crew-neck long-sleeve shirt, straight gray trousers and plain gray flat shoes. Relaxed front-facing standing posture, arms slightly away from torso, hands and both feet fully visible, entire figure well inside the frame with generous margin. Warm off-white seamless studio background, soft even lighting, clear recognizable face and natural adult body proportions. Square composition. Entirely invented person, do not resemble any real individual or celebrity. No text, watermark, brand marks, jewelry, collage or other people.';
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const write = (file, value) => fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
const original = (image) => path.join(root, 'public', image);

export function makeEvaluationPlan(materials, generatePrompt, promptOptions) {
  const index = new Map(materials.map((m) => [m.id, m]));
  return {
    v: 1,
    kind: 'synthetic-tryon-evaluation',
    state: 'awaiting-budget-approval',
    model: 'gpt-image-2.6-sunburst',
    settings: { size: '1024x1024', quality: 'auto', n: 1, outputFormat: 'png' },
    budget: {
      limitUsd: 3,
      estimatePerAttemptUsd: 0.25,
      sdkMaxAttempts: 3,
      actualBilledUsd: null,
      note: 'Conservative planning allowance, not a quoted API price or invoice. Reserve three SDK attempts before each call; stop when the remaining allowance cannot cover them.',
    },
    person: {
      id: 'synthetic-person',
      image: 'synthetic-person.png',
      synthetic: true,
      prompt: SYNTHETIC_PERSON_PROMPT,
      inputImages: 0,
    },
    cases: EVALUATION_CASES.map(([id, title, titleZh, clothingId, poseId]) => {
      const clothing = index.get(clothingId);
      const pose = index.get(poseId);
      assert(
        clothing?.role === 'clothing' && pose?.role === 'pose',
        `Missing evaluation references: ${id}`,
      );
      return {
        id,
        title,
        titleZh,
        materialIds: [clothingId, poseId],
        references: [clothing, pose].map((material) => ({
          id: material.id,
          role: material.role,
          image: material.image,
          sha256: hash(fs.readFileSync(original(material.image))),
          source: material.source,
          license: material.license,
        })),
        inputOrder: ['synthetic-person', clothingId, poseId],
        recipe: {
          v: 1,
          kind: 'tryon',
          materialIds: [clothingId, poseId],
          settings: promptOptions.recipeSettings,
        },
        prompt: generatePrompt({
          clothingCount: 1,
          referenceRoles: ['pose'],
          keepBackground: promptOptions.recipeSettings.keepBackground,
          keepPose: promptOptions.recipeSettings.keepPose,
          backgroundHint: promptOptions.backgroundHint,
          styleHint: promptOptions.styleHint,
          referenceHints: { pose: getMaterialPrompt(pose) },
        }),
        output: `${id}.png`,
      };
    }),
  };
}

function verifyInputs(plan) {
  for (const item of plan.cases)
    for (const reference of item.references) {
      assert.equal(
        hash(fs.readFileSync(original(reference.image))),
        reference.sha256,
        `${reference.id}: input changed`,
      );
    }
}
function png(file) {
  const bytes = fs.readFileSync(file);
  assert(
    bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a' &&
      bytes.readUInt32BE(16) === 1024 &&
      bytes.readUInt32BE(20) === 1024,
    `${file}: expected 1024 square PNG`,
  );
  return hash(bytes);
}
function jobFor(plan, id) {
  return id === plan.person.id ? plan.person : plan.cases.find((item) => item.id === id);
}
function outputFor(plan, job) {
  return job === plan.person ? plan.person.image : job.output;
}
function verifyPromptFile(directory, job) {
  assert.equal(
    fs.readFileSync(path.join(directory, `${job.id}.txt`), 'utf8'),
    job.prompt + '\n',
    'Actual CLI prompt file differs from approved plan',
  );
}

export function reserveEvaluationJob(directory, id) {
  const plan = read(path.join(directory, 'plan.json'));
  const approval = read(path.join(directory, 'approval.json'));
  const ledgerFile = path.join(directory, 'budget.json');
  const ledger = read(ledgerFile);
  assert(
    approval.approved === true &&
      approval.planSha256 === hash(fs.readFileSync(path.join(directory, 'plan.json'))) &&
      approval.limitUsd === plan.budget.limitUsd,
    'Explicit approval for this exact plan is required',
  );
  assert(!ledger.inFlight, 'Settle the current call before another paid call');
  assert(
    !ledger.runs.some((run) => run.id === id),
    'Run ID exists; never repeat a paid call blindly',
  );
  const job = jobFor(plan, id);
  assert(job, 'Unknown approved job');
  verifyPromptFile(directory, job);
  assert(!fs.existsSync(path.join(directory, outputFor(plan, job))), 'Output already exists');
  verifyInputs(plan);
  const inputs =
    job === plan.person
      ? []
      : [
          {
            role: 'person',
            image: plan.person.image,
            sha256: png(path.join(directory, plan.person.image)),
          },
          ...job.references,
        ];
  if (job !== plan.person)
    assert(
      ledger.runs.some(
        (run) =>
          run.id === plan.person.id && run.exitCode === 0 && run.outputSha256 === inputs[0].sha256,
      ),
      'Synthetic input needs a successful traced generation',
    );
  if (job !== plan.person) {
    const personReview = read(path.join(directory, 'person-review.json'));
    assert(
      personReview.synthetic === true &&
        personReview.status === 'passed' &&
        personReview.sha256 === inputs[0].sha256 &&
        personReview.reviewer?.trim() &&
        personReview.notes?.trim() &&
        !Number.isNaN(Date.parse(personReview.reviewedAt)),
      'Visually review the exact fictional adult input before producing try-on cases',
    );
  }
  const reserveUsd = plan.budget.estimatePerAttemptUsd * plan.budget.sdkMaxAttempts;
  assert(
    ledger.estimatedSpentUsd + reserveUsd <= plan.budget.limitUsd,
    'Budget cannot cover worst-case SDK retries',
  );
  const run = {
    id,
    reservedUsd: reserveUsd,
    inputs,
    promptSha256: hash(job.prompt),
    planSha256: hash(fs.readFileSync(path.join(directory, 'plan.json'))),
    startedAt: new Date().toISOString(),
  };
  ledger.inFlight = run;
  write(ledgerFile, ledger);
  return run;
}

export function settleEvaluationJob(directory, id, exitCode) {
  assert(Number.isInteger(exitCode) && exitCode >= 0 && exitCode <= 255);
  const plan = read(path.join(directory, 'plan.json'));
  const ledgerFile = path.join(directory, 'budget.json');
  const ledger = read(ledgerFile);
  const run = ledger.inFlight;
  assert(run?.id === id, 'Only the reserved run may settle');
  const job = jobFor(plan, id);
  verifyPromptFile(directory, job);
  assert.equal(run.promptSha256, hash(job.prompt), 'Approved prompt changed after reservation');
  assert.equal(
    run.planSha256,
    hash(fs.readFileSync(path.join(directory, 'plan.json'))),
    'Plan changed after reservation',
  );
  verifyInputs(plan);
  const log = fs.readFileSync(path.join(directory, `${id}.log`), 'utf8');
  const attempts = Math.max(
    1,
    (log.match(/HTTP Request: POST .*\/images\/(?:edits|generations)/g) || []).length,
    (log.match(/Retrying request to /g) || []).length + 1,
  );
  assert(
    attempts <= plan.budget.sdkMaxAttempts,
    'Unexpected retry count; investigate before continuing',
  );
  const estimatedUsd = attempts * plan.budget.estimatePerAttemptUsd;
  assert(estimatedUsd <= run.reservedUsd);
  const file = path.join(directory, outputFor(plan, job));
  if (exitCode === 0) run.outputSha256 = png(file);
  Object.assign(run, {
    exitCode,
    attempts,
    estimatedUsd,
    completedAt: new Date().toISOString(),
    state: exitCode === 0 ? 'awaiting-visual-review' : 'failed-needs-investigation',
  });
  ledger.estimatedSpentUsd += estimatedUsd;
  ledger.runs.push(run);
  ledger.inFlight = null;
  write(ledgerFile, ledger);
  return run;
}

export function validateEvaluationReview(plan, review) {
  assert(
    review?.reviewer?.trim() && !Number.isNaN(Date.parse(review.reviewedAt)),
    'Named reviewer and review timestamp required',
  );
  assert(
    review.person?.synthetic === true &&
      review.person?.status === 'passed' &&
      review.person?.notes?.trim(),
    'New fictional adult input must be reviewed, with no real-person source',
  );
  assert(
    review.cases?.length === plan.cases.length &&
      new Set(review.cases.map((item) => item.id)).size === plan.cases.length,
    'Review every case exactly once',
  );
  for (const item of plan.cases) {
    const result = review.cases.find((record) => record.id === item.id);
    assert(result, `Missing review ${item.id}`);
    assert(['passed', 'failed'].includes(result.status));
    for (const dimension of REVIEW_DIMENSIONS)
      assert(
        Number.isInteger(result[dimension]?.score) &&
          result[dimension].score >= 0 &&
          result[dimension].score <= 2 &&
          result[dimension].notes?.trim(),
        `${item.id}: ${dimension} requires a score and observation`,
      );
    if (result.status === 'passed')
      assert(
        REVIEW_DIMENSIONS.every((dimension) => result[dimension].score === 2),
        `${item.id}: publication requires all four criteria to pass`,
      );
    assert(
      ['approved', 'local-only'].includes(result.publication),
      'Explicit publication decision required',
    );
    assert(
      result.publication !== 'approved' || result.status === 'passed',
      'Failed outputs stay local',
    );
  }
}

export function exportReviewedEvaluation(directory, publicFolder) {
  const plan = read(path.join(directory, 'plan.json'));
  const ledger = read(path.join(directory, 'budget.json'));
  const review = read(path.join(directory, 'review.json'));
  validateEvaluationReview(plan, review);
  verifyInputs(plan);
  assert(!ledger.inFlight && ledger.estimatedSpentUsd <= plan.budget.limitUsd);
  const personSha = png(path.join(directory, plan.person.image));
  const personRun = ledger.runs.find((run) => run.id === plan.person.id);
  assert(personRun?.outputSha256 === personSha && personRun.exitCode === 0);
  const approved = review.cases.filter((item) => item.publication === 'approved');
  assert(approved.length, 'No reviewed public cases; do not create an empty gallery');
  const relative = path.relative(path.join(root, 'public'), path.resolve(publicFolder));
  assert(
    relative && !relative.startsWith('..') && !path.isAbsolute(relative),
    'Public export must be inside public/',
  );
  const personImage = `${relative}/synthetic-person.png`;
  const manifest = {
    v: 1,
    kind: plan.kind,
    model: plan.model,
    settings: plan.settings,
    person: { image: personImage, sha256: personSha, synthetic: true, prompt: plan.person.prompt },
    cases: approved.map((result) => {
      const item = plan.cases.find((record) => record.id === result.id);
      const outputSha = png(path.join(directory, item.output));
      const run = ledger.runs.find((record) => record.id === item.id);
      assert(
        run?.exitCode === 0 &&
          run.outputSha256 === outputSha &&
          run.inputs[0].sha256 === personSha &&
          run.promptSha256 === hash(item.prompt),
        `${item.id}: reviewed output/input trace changed`,
      );
      assert(
        result.outputSha256 === outputSha && review.person.sha256 === personSha,
        'Review must bind the exact inspected image bytes',
      );
      return {
        id: item.id,
        title: item.title,
        titleZh: item.titleZh,
        materialIds: item.materialIds,
        references: item.references,
        output: { image: `${relative}/${item.output}`, sha256: outputSha },
        review: { ...result, reviewer: review.reviewer, reviewedAt: review.reviewedAt },
        prompt: item.prompt,
      };
    }),
  };
  assert(!fs.existsSync(publicFolder), 'Choose a new public folder; never replace reviewed images');
  fs.mkdirSync(publicFolder, { recursive: true });
  fs.copyFileSync(
    path.join(directory, plan.person.image),
    path.join(publicFolder, plan.person.image),
  );
  for (const item of manifest.cases)
    fs.copyFileSync(
      path.join(directory, `${item.id}.png`),
      path.join(publicFolder, `${item.id}.png`),
    );
  write(path.join(publicFolder, 'manifest.json'), manifest);
  return manifest;
}

async function main() {
  const [command = 'prepare', directoryArg = 'output/tryon-evaluation/2026-11-28', extra] =
    process.argv.slice(2);
  const directory = path.resolve(directoryArg);
  if (command === 'prepare' || command === 'check') {
    const { createServer } = await import('vite');
    const server = await createServer({
      configFile: false,
      server: { middlewareMode: true },
      appType: 'custom',
      root,
    });
    try {
      const { generateTryOnPrompt } = await server.ssrLoadModule(
        '/services/gemini/prompts/tryOn.ts',
      );
      const options = await server.ssrLoadModule('/constants/tryOn.ts');
      const recipeSettings = {
        background: options.DEFAULT_TRYON_BACKGROUND,
        style: options.DEFAULT_TRYON_STYLE,
        outputSize: '1K',
        aspectRatio: '1:1',
        quantity: 1,
        keepBackground: true,
        keepPose: false,
      };
      const plan = makeEvaluationPlan(
        read(path.join(root, 'constants/tryOnMaterials.json')),
        generateTryOnPrompt,
        {
          recipeSettings,
          backgroundHint: options.TRYON_BACKGROUNDS.find(
            (item) => item.id === recipeSettings.background,
          ).promptHint,
          styleHint: options.TRYON_STYLES.find((item) => item.id === recipeSettings.style)
            .promptHint,
        },
      );
      if (command === 'check') {
        const saved = read(path.join(directory, 'plan.json'));
        assert.deepEqual(
          saved,
          plan,
          'Plan must exactly match current application prompts, recipes and reference bytes',
        );
        verifyInputs(saved);
        for (const job of [plan.person, ...plan.cases])
          assert.equal(
            fs.readFileSync(path.join(directory, `${job.id}.txt`), 'utf8'),
            job.prompt + '\n',
            'Prompt file changed',
          );
        console.log('Evaluation plan matches current application prompts and reference bytes.');
        return;
      }
      assert(
        !fs.existsSync(path.join(directory, 'plan.json')),
        'Existing run is resumable; do not replace its plan',
      );
      fs.mkdirSync(directory, { recursive: true });
      write(path.join(directory, 'plan.json'), plan);
      write(path.join(directory, 'budget.json'), {
        limitUsd: plan.budget.limitUsd,
        estimatedSpentUsd: 0,
        actualBilledUsd: null,
        inFlight: null,
        runs: [],
      });
      for (const job of [plan.person, ...plan.cases])
        fs.writeFileSync(path.join(directory, `${job.id}.txt`), job.prompt + '\n');
      console.log(
        JSON.stringify({
          directory,
          state: plan.state,
          results: plan.cases.length,
          newSyntheticInputs: 1,
          callsMade: 0,
          planSha256: hash(fs.readFileSync(path.join(directory, 'plan.json'))),
        }),
      );
    } finally {
      await server.close();
    }
  } else if (command === 'reserve')
    console.log(JSON.stringify(reserveEvaluationJob(directory, extra)));
  else if (command === 'settle')
    console.log(JSON.stringify(settleEvaluationJob(directory, extra, Number(process.argv[5]))));
  else if (command === 'publish')
    console.log(
      JSON.stringify({
        cases: exportReviewedEvaluation(directory, path.resolve(extra)).cases.length,
      }),
    );
  else
    throw Error(
      'Use prepare, check, reserve <id>, settle <id> <exit>, or publish <new-public-folder>',
    );
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
