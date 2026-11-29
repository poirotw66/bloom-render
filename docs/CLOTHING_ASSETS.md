# Clothing references

The catalog contains 1,330 clothing references: three original SVG
illustrations, 93 AI-generated main-garment references and 1,234 AI-generated
coordinated garment sets. Main-garment references may include accessories.
Coordinated sets include complete outfits as well as underwear and loungewear
sets; these are not interchangeable single garments.

The first twelve generated garments are recorded in
[`clothing-generation-manifest.json`](../public/images/tryon-materials/clothing-generation-manifest.json).
The earlier 60-image batch adds 36 garments and 24 poses. The completed
1,000-subject target adds 902 outfits and 74 new poses; its other 24 poses came
from that earlier batch. See [the complete generation record](GENERATED_REFERENCES.md)
and [progress data](reference-generation-progress.json).

The approved 166-subject continuation adds 166 complete outfits. Its nine
`remaining-166-batch-*-manifest.json` files preserve the same prompt, settings,
reviewed image and original PNG provenance as the first target.

Each generated clothing image came from original generic text without input
photographs, real models or PoseWear gallery images. The public manifests
preserve the requested `gpt-image-2.6-sunburst` model, generation settings, exact
prompt and image hashes. Existing single garments ship as their original PNGs.
New target outfits ship as reviewed WebPs with an original PNG parent hash.
All original PNGs and private billing ledgers remain in ignored local archives.

Catalog try-on prompts describe the intended cut, fabric, color and layering.
They omit the flat-lay generation instructions, so applying a reference asks for
an outfit on the uploaded person rather than another product photograph.

Generated images use `LicenseRef-AI-Generated`, distinct from the original CC0
SVG and deterministic 3D studies. The directory's
[use statement](../public/images/tryon-materials/LICENSE.txt) describes the scope.
No user portraits or prior private try-on results are included.

`npm run check:csp` checks every reviewed generation batch against its trusted
ID/role registry, settings, dimensions and hashes. The production build repeats
those checks against `dist/`. Removing registered items, dropping AI provenance,
changing bytes or omitting a manifest fails validation. Asset checks do not
establish actual try-on quality; the [evaluation procedure](TRYON_EVALUATION.md)
records that separately.

The approved 271-image continuation has integrated 270 references: 211 clothing
references and 59 poses. Its clothing adds 166 coordinated sets and 45 main
garments (11 shorts, six robes, 22 dresses and six skirts). Accessories alone do
not make a complete outfit, so main garments use their corresponding categories.
After API credits were replenished, all 45 missing generations and one pose
correction passed visual review and integration. One original API safety refusal
remains excluded without retry. See [the continuation record](qa/remaining-271-review.json).
