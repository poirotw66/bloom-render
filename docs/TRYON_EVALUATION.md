# Representative try-on evaluation

Status on 2026-11-29: the separately approved US$3 run is complete. One new
fictional adult input and all six test outputs were generated through the real
Images API. Manual inspection, independently cross-checked against every
reference, passed three outputs and kept three failed outputs local. The three
passed cases are registered in the [reviewed public manifest](../public/examples/tryon-evaluation-2026-11-29/manifest.json).

Seven logical calls completed without retries. The ledger accounts for
**US$1.75 of planning allowance**, below the US$3 ceiling. This is seven
US$0.25 allowances, not a measured API invoice; actual billing remains
unknown in the local ledger and the API invoice is authoritative.

This evaluation uses one newly invented adult synthetic person and six real
try-on results. It never uses a user portrait, an upstream PoseWear photograph
or an older example image as proof of consent. Preparing a plan makes no API
calls. The completed US$70 asset-generation round does not authorize this run.

## Completed sample results

| Case                                | Review | Publication | Observation                                                                                                         |
| ----------------------------------- | ------ | ----------- | ------------------------------------------------------------------------------------------------------------------- |
| Spring layers, hands on hips        | Passed | Public      | Person, layered outfit and hands-on-hips structure agree.                                                           |
| Summer trousers, walking line art   | Passed | Public      | White shirt, yellow trousers and accessories remain present with the walking stride.                                |
| Autumn seated outfit                | Failed | Local only  | The brown shoulder bag is missing although the blouse, trousers, boots and seated pose agree.                       |
| Winter layers, over-shoulder stance | Passed | Public      | The layered outfit, bag, beret and turned stance agree; the back view hides front garment details.                  |
| Floral dress, walking depth         | Failed | Local only  | A hand is raised to the bag strap instead of remaining near the hip; the lead leg differs from the depth reference. |
| Frill dress, squatting              | Failed | Local only  | The squat, dress, socks and shoes agree, but the black bow bag is missing.                                          |

This is one synthetic identity and six selected combinations. Three passes
under this rubric are not a general accuracy estimate for other people,
garments or poses. No regeneration replaced the first-attempt failures. All
seven original PNGs, exact prompts, spending records and both root and
independent review reports remain in ignored local
`output/tryon-evaluation/2026-11-28/`. Only the newly synthetic input and the
three passed results are public. No user portrait, old example photograph or
PoseWear source image was used.

## Prepare and approve

Run `node scripts/tryon-evaluation.mjs prepare` once. It writes an ignored local
run at `output/tryon-evaluation/2026-11-28/`, with a JSON plan, seven exact prompt
files and an empty budget ledger. Existing runs cannot be overwritten. The six
cases cover spring layers/standing, summer trousers/walking, autumn/seated,
winter layers/standing, a floral dress/walking depth, and a frill dress/squatting.

The plan uses the real application's prompt builder, pose representation hints
and default style. Each case records its recipe, model, quality, image order and
exact input hashes. Output is 1K square PNG. The provider's default auto quality
is retained. This is a direct Images API test of the application's request
semantics; browser selection/history behavior is tested separately in Playwright.

`node scripts/tryon-evaluation.mjs check <run>` recomputes the plan against current
application helpers and reference bytes. It fails if prompts or input hashes
change. After explicit user approval, the operator records `approval.json` with
`approved: true`, the printed `planSha256`, and `limitUsd: 3`. The scope includes
one new synthetic input, six outputs and retries. No approval file is created
by preparation.

## Execute with a spending checkpoint

Use the unchanged imagegen skill CLI, not a custom SDK runner. Before each call,
run `node scripts/tryon-evaluation.mjs reserve <run> <id>`. It refuses an unapproved
plan, a duplicate output, a concurrent job or an insufficient allowance. Each
logical call reserves three SDK attempts at US$0.25 per attempt. This is a
conservative planning allowance, not an API price quote or an actual invoice.
The real API invoice is authoritative. A failed call also consumes an estimated
allowance. Do not silently restart a failed run or replace an existing output.

Generate `synthetic-person` with its `.txt` prompt and no input images. Inspect
it before editing and write `person-review.json` with `synthetic: true`,
`status: passed`, its `sha256`, a named `reviewer`, `reviewedAt` and observed
`notes`. Case reservation requires this byte-bound review. It must depict a fictional, fully clothed adult with a clear
face, hands and feet, with no logos or visible likeness claim. For each case use
CLI `edit` with images in the exact plan order: synthetic person, clothing, pose.
Use `--model gpt-image-2.6-sunburst --size 1024x1024 --quality auto --output-format png
--no-augment`, its exact `--prompt-file` and unique `--out` PNG. Set
`OPENAI_LOG=info` and retain each CLI log as `<id>.log`. Keep keys in the local
`.env` and never copy them into this run or a public record.

After observing the terminal status, run
`node scripts/tryon-evaluation.mjs settle <run> <id> <exit-code>`.
Settlement counts SDK retries conservatively, binds the output hash and releases
unused reserve. A process that exits without a usable image is a recorded
failure, not a completed quality test. Stop when the allowance cannot cover the
next call. The tool performs bookkeeping only; it never calls a provider.

## Inspect every result

View the synthetic input, clothing, pose and full output together, then inspect
the output at full size. Store `review.json` locally, naming the reviewer and
`reviewedAt`. Bind the inspected synthetic input and each result with their
SHA-256 hashes. Score every dimension with an observation:

| Dimension         | 0                                 | 1                                  | 2                                                     |
| ----------------- | --------------------------------- | ---------------------------------- | ----------------------------------------------------- |
| personConsistency | Different person                  | Identity drift                     | Face, skin tone and adult proportions preserved       |
| garmentFidelity   | Wrong outfit                      | Missing or altered important piece | Cuts, colors, layering and relevant accessories agree |
| poseCompliance    | Wrong posture                     | Partial posture match              | Body direction, support and limbs follow reference    |
| artifacts         | Major anatomy/composition failure | Visible issue                      | No visible anatomy, garment or framing problem        |

Every result remains in the report, including initial failures. Do not discard a
failure to manufacture a perfect score. Case `status` is `passed` only when all
four dimensions score 2. `publication` is a separate explicit choice of
`approved` or `local-only`; failed cases must stay local. Synthetic-image tests
cannot establish accuracy for every human identity or garment combination.

## Publish a reviewed case

`node scripts/tryon-evaluation.mjs publish <run> public/examples/tryon-evaluation-<id>`
requires a fully reviewed synthetic input, a completed input/output trace and
at least one case with `status: passed` and `publication: approved`. It verifies
all hashes before copying. Existing public folders cannot be overwritten.
Only passed cases are exported. The manifest contains `synthetic: true`, actual
model/settings, exact prompt, references, output hashes and observed review.
No billing records, rejected outputs, API keys or private photos are published.

Register the reviewed manifest with the showcase's trusted registry before it
is shown. Without an actual reviewed manifest, the application displays no
placeholder case or invented result. The case action applies clothing/pose
references only. It retains the user's person and never starts paid generation.
