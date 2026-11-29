# Generated clothing and pose references

The completed target covers 1,000 unique subjects from the 1,695-subject research
inventory: 98 single-view poses and 902 complete outfits. It reuses 24 reviewed
poses from the earlier batch and adds 976 original images. The approved
166-subject continuation is also complete, bringing source coverage to 1,166
subjects: 98 poses and 1,068 outfits. The whole material
catalog contains 1,676 exact IDs: 1,330 clothing, 344 pose and two lighting
references. Pose groups can present several exact IDs on one browsing card.

The first twelve garments and the earlier 60-image batch retain their original
PNG bytes. The 49 `target-1000-batch-*-manifest.json` files in
[`public/images/tryon-materials`](../public/images/tryon-materials) record the new
images. Their generation used `gpt-image-2.6-sunburst`, 1024×1024 medium-quality
PNG output, original text prompts and no input photographs. Each manifest binds
the exact prompt, subject source ID, original PNG SHA-256 and distributed WebP
SHA-256. The website ships 976 quality-95 WebPs; three use lossless WebP because
the lossy version fell below the recorded fidelity threshold.

Nine `remaining-166-batch-*-manifest.json` files record the additional 166
outfits generated on 2026-11-29 using the same model and settings. All 166 were
visually reviewed; 164 ship as quality-95 WebPs and two use lossless WebP to
meet the fidelity threshold. Recorded PSNR is at least 38 dB against the
original PNGs. Original PNGs total 269,265,054 bytes;
distributed WebPs total 38,635,102 bytes. All 1,112 previous catalog entries and
their image bytes are preserved. The continuation's retry-aware cost estimate
is US$7.83854 against the approved US$15 ceiling; actual billing is not recorded.
The remaining 529 topics were separately reviewed; the next continuation is described below.

The next approved continuation requested 271 new images after text-topic
review and deduplication. It has integrated 270 references: 211 clothing
references and 59 neutral poses in 14 `remaining-271-batch-*-manifest.json` files.
Source coverage is now 1,436 of 1,695 subjects. After an account credit stop,
all 45 missing generations and one elbow-support correction were completed,
inspected and integrated. The originally API-rejected pose remains excluded
without retry. A subsequent text review confirmed 130 topic aliases to existing reviewed
references without new images or API calls. Coverage including those aliases
is 1,566 source topics; 1,436 subjects have individually generated references.
All other 128 approved topics now have explicitly neutral replacements: 73 single-person and 55 two-person studies. They are not reproductions of the original erotic actions. The catalog now addresses 1,694 inventory topics including aliases and replacements; the one original API refusal remains excluded without retry. See [topic reuse and remaining poses](generation/TOPIC_REUSE.md). All 1,502 catalog rows present before resumption
are preserved. The historical 271-item run conservative attempt estimate is US$16.829275
against the original US$20 ceiling; actual invoiced usage is not recorded.
See [the execution review](qa/remaining-271-review.json).

Originals remain in ignored local archives:

- New 976 PNGs: `output/imagegen/target-1000-2026-11-28/selected/`.
- Prior 24 pose PNGs: `output/imagegen/batch-2026-11-28/selected/`.
- Additional 166 PNGs and reviewed prompt list:
  `output/imagegen/remaining-166-2026-11-29/selected/` and `remaining-166.csv`
  in the same run directory.
- New 270 PNGs: `output/imagegen/remaining-271-2026-11-29/selected/`; status,
  original prompts and exact submitted prompts are in `remaining-271.csv` in
  that run directory. One rejected first-attempt pose remains local only.
- New 128 neutral PNGs: `output/imagegen/neutral-128-2026-11-29/selected/`;
  exact prompts, hashes and status in `neutral-128.csv` in the same run directory.
- Full research inventory and completion list: paths in the tracked
  [progress record](reference-generation-progress.json).

The source subject IDs describe text-topic research only. No upstream PoseWear
image was downloaded, supplied to the model or copied into this library. These
outputs use `LicenseRef-AI-Generated` and the directory's
[use statement](../public/images/tryon-materials/LICENSE.txt), rather than the CC0
dedication for original SVG and deterministic 3D references. The upstream MIT
notice remains at `public/licenses/posewear-MIT.txt`.

AI pose entries are faceless synthetic mannequins in opaque gray bodysuits.
They carry posture and camera metadata, with a single reviewed view (front, back or three-quarter). They are visual pose studies, without measured depth or a generated
line-art/depth pair. The existing deterministic 3D studies retain their real
paired representations. Try-on prompts transfer body structure without copying
the mannequin, bodysuit or rendering style.

`constants/generatedMaterialBatches.mjs` and `generatedTargetBatches.mjs` register
the approved material identities and roles. Source and built checks validate
those registries, model/settings, dimensions and exact image hashes. A manifest
alone cannot authorize a new catalog image. These checks preserve reviewed
files and provenance; they do not claim that AI generation is reproducible.

Image inspection and successful workflow tests establish asset and integration
quality. They do not establish real try-on accuracy for every combination.
See [the representative evaluation procedure](TRYON_EVALUATION.md) for paid
sample tests, a synthetic input, recorded failures and publication decisions.

The [neutral 128 checkpoint](generation/neutral-128-checkpoint.json) records all
new hashes, subject counts and cumulative spending. Each paired pose has
`subjectCount: 2` and routes to multi-person composition with exactly two
identity portraits plus the pose image. Single-person try-on and recipes reject
these entries. See [the workflow and review record](generation/TOPIC_REUSE.md).
All 1,548 pre-existing catalog rows and image hashes were preserved.

The multi-person route uses `constants/twoPersonMaterials.json`, an exact derived
view of the 55 paired poses, so it does not parse the full 1,676-entry catalog on
startup. After canonical catalog changes run `npm run materials:two-person`;
`npm run check:two-person` verifies all fields before production builds. This
view preserves prompts, licensing and provenance and does not add catalog
subjects or images.
