# Documentation

User- and contributor-facing docs for BloomRender. Internal planning notes were removed from this folder.

| Doc                                                  | Audience     | Description                                                                                         |
| ---------------------------------------------------- | ------------ | --------------------------------------------------------------------------------------------------- |
| [STUDIO.md](./STUDIO.md)                             | Users        | Workflow branches, recovery, conversion and encrypted backups                                       |
| [LAYERS.md](./LAYERS.md)                             | Users        | Non-destructive image editing, masks and portable projects                                          |
| [QUALITY.md](./QUALITY.md)                           | Users        | Series, reference fidelity, model benchmarks and billing                                            |
| [showcase/](./showcase/README.md)                    | README       | Current Wave K/L UI screenshots + core-flow GIF used by the root README                             |
| [BLOOMRENDER_MANUAL.md](./BLOOMRENDER_MANUAL.md)     | Users        | Illustrated walkthrough (Traditional Chinese): generate, ID photo, portrait, travel, try-on, editor |
| [SCENE_IMAGES_SOURCES.md](./SCENE_IMAGES_SOURCES.md) | Setup        | Scene thumbs/refs layout and optional full-res downloads                                            |
| [SCENE_IMAGES_STATUS.md](./SCENE_IMAGES_STATUS.md)   | Setup        | Full scene list, filenames, and readiness status                                                    |
| [TYPES.md](./TYPES.md)                               | Contributors | Where shared vs feature-local TypeScript types live                                                 |

Material library and evaluation records:

- [Topic reuse and remaining poses](generation/TOPIC_REUSE.md) — 130 verified text-topic mappings; 1,566 covered topics, including 1,436 individually generated subjects. All 128 approved neutral replacements are complete; 1,694 topics addressed and one API refusal excluded.

- [Generation resume checkpoint](generation/README.md) — versioned pending prompts, completed image hashes and retained budget authorization.

- [Generated references](GENERATED_REFERENCES.md) — 1,436 completed inventory subjects and 1,676 catalog materials; original PNG and distributed WebP provenance.
- [Clothing assets](CLOTHING_ASSETS.md) — single garments, complete outfits and generated-image use statements.
- [Try-on evaluation](TRYON_EVALUATION.md) — six representative tests, a new synthetic adult input, spending checkpoints, quality rubric and reviewed-case publication.
- [Generation progress](reference-generation-progress.json) — machine-readable completion and remaining inventory.
- [166-item continuation review](qa/remaining-166-review.json) — approved generation, visual review, preservation audit and integration checks.
- [271-item continuation review](qa/remaining-271-review.json) — 270 reviewed integrations, completed credit-resume work and one retained API refusal.
- [Remaining reference proposal](REMAINING_REFERENCE_PLAN.md) — all 529 remaining source rows reviewed; 271 new images approved after exact-topic deduplication; 270 integrated after credit resumption; one API refusal excluded.

Wave Y/Z feature routes (also in root README):

- `/style-collage` — one photo × 4–6 viral styles → collage with grid/banner/story layouts, labels/borders, PNG/JPG, version regenerate.
- `/multi-person` — 2–4 portraits + multi-person viral templates; paired pose references require exactly two portraits (identity-preserving prompts, version regenerate).
- Viral pack: holiday + pet filter chips, favorites/recent (`bloom_viral_*` localStorage).

README showcase assets: [`docs/showcase/`](./showcase/). Older manual step photos still live under [`images/`](../images/) at the repo root.

- [Neutral 128 checkpoint](generation/neutral-128-checkpoint.json) and [review](qa/neutral-128-review.json) — 73 single-person and 55 two-person references, checked and integrated within the cumulative US$25 limit.

- [Two-person workflow review](qa/two-person-workflow.md) — visual pose selection, portrait replacement, draft/result consistency and responsive validation.

- [Two-person payload and workflow follow-up](qa/two-person-workflow-followup.md) — 55-row synchronized view, decoded JavaScript budget, workspace-specific validation and original design-check classification.

- [Two-person performance closure](qa/two-person-performance.md) — all five remaining performance warnings resolved; deferred-flow recovery and original-reference integrity verified.
