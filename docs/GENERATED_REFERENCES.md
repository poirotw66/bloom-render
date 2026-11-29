# Generated clothing and pose references

The completed target covers 1,000 unique subjects from the 1,695-subject research
inventory: 98 single-view poses and 902 complete outfits. It reuses 24 reviewed
poses from the earlier batch and adds 976 original images. The approved
166-subject continuation is also complete, bringing source coverage to 1,166
subjects: 98 poses and 1,068 outfits. The whole material
catalog contains 1,502 exact IDs: 1,292 clothing, 208 pose and two lighting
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
review and deduplication. It has integrated 224 images: 173 clothing references
and 51 neutral poses, recorded in 12 `remaining-271-batch-*-manifest.json` files.
Source coverage is now 1,390 of 1,695 subjects. Generation stopped when the API
reported `credit_balance_exhausted`: 45 subjects await generation and one pose
awaits a quality correction. Another pose was rejected by API safety review and
will not be retried. The other 258 source rows remain separate reuse/scope
proposals and are not counted complete. All 1,278 pre-continuation catalog rows
and image bytes are preserved. See [the execution review](qa/remaining-271-review.json).

Originals remain in ignored local archives:

- New 976 PNGs: `output/imagegen/target-1000-2026-11-28/selected/`.
- Prior 24 pose PNGs: `output/imagegen/batch-2026-11-28/selected/`.
- Additional 166 PNGs and reviewed prompt list:
  `output/imagegen/remaining-166-2026-11-29/selected/` and `remaining-166.csv`
  in the same run directory.
- New 224 PNGs: `output/imagegen/remaining-271-2026-11-29/selected/`; status,
  original prompts and exact submitted prompts are in `remaining-271.csv` in
  that run directory. One rejected first-attempt pose remains local only.
- Full research inventory and completion list: paths in the tracked
  [progress record](reference-generation-progress.json).

The source subject IDs describe text-topic research only. No upstream PoseWear
image was downloaded, supplied to the model or copied into this library. These
outputs use `LicenseRef-AI-Generated` and the directory's
[use statement](../public/images/tryon-materials/LICENSE.txt), rather than the CC0
dedication for original SVG and deterministic 3D references. The upstream MIT
notice remains at `public/licenses/posewear-MIT.txt`.

AI pose entries are faceless synthetic mannequins in opaque gray bodysuits.
They carry posture and camera metadata, with a single eye-level three-quarter
view. They are visual pose studies, without measured depth or a generated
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
