# public/examples

Example output shown on the home gallery and on each feature page's empty
state, wired up in `constants/examples.ts`.

The original loose `.webp` files listed below are **crops of real runs of this app**, taken from the UI screenshots in
`/images` that `docs/BLOOMRENDER_MANUAL.md` documents. The screenshots include
the app's own chrome — headers, parameter cards, download buttons — which would
look wrong rendered back inside the app, so each generated photo was cut out of
its screenshot and re-encoded as WebP (long edge capped at 720px, quality 80).

## Reviewed synthetic try-on cases

The separate [`tryon-evaluation-2026-11-29/`](tryon-evaluation-2026-11-29/manifest.json)
folder contains one newly AI-generated fictional adult and three actual Images
API try-on outputs. These PNGs are original API output bytes, not screenshot
crops, UI mockups or user photographs. Their manifest records the requested
model/settings, exact prompts, clothing/pose reference hashes and the observed
quality review. The trusted registry and source/built checks bind the public
manifest and every person/output/reference image with SHA-256.

The six-case evaluation passed spring layers, summer walking trousers and
winter layers. Autumn sitting, floral walking depth and frill squatting remain
local failures due to missing bags or mismatched pose structure. They are not
silently presented as successful examples. The UI identifies the person as
synthetic; applying a case keeps the visitor's uploaded person and does not
start paid generation. See [the evaluation procedure and results](../../docs/TRYON_EVALUATION.md).

The home slider uses 768 × 768 WebP copies of the full `synthetic-person.png`
and `spring-layers.png` frames (`home-tryon-before.webp` and
`home-tryon-after.webp`, respectively).

## Original screenshot-derived examples

| File                   | Cropped from                 | Shown as                          |
| ---------------------- | ---------------------------- | --------------------------------- |
| `generate-1/2.webp`    | `generate_2_image.webp`      | Generate: two takes on one prompt |
| `editor-before.webp`   | `edit_1_prompt.webp`         | Editor: compare slider, before    |
| `editor-after.webp`    | `edit_2_image.webp`          | Editor: compare slider, after     |
| `idphoto-before.webp`  | `idphoto_1_messy_image.webp` | ID photo: the casual source shot  |
| `idphoto-after.webp`   | `idphoto_2_messy_idp.webp`   | ID photo: result, open collar     |
| `idphoto-after-2.webp` | `idphoto_2_messy_idp.webp`   | ID photo: result, shirt and tie   |
| `portrait-1/2.webp`    | `portrait_3_full.webp`       | Portrait: two studio setups       |
| `travel-1.webp`        | `travel_3_man.webp`          | Travel: Eiffel Tower, snow        |
| `travel-2.webp`        | `travel_5_couple_img.webp`   | Travel: Yehliu Geopark, couple    |
| `tryon-before.webp`    | `tryon_3_girl.webp`          | Try-on: the uploaded photo        |
| `tryon-after.webp`     | `tryon_4_girl_img.webp`      | Try-on: result, style 1           |
| `tryon-after-2.webp`   | `tryon_4_girl_img.webp`      | Try-on: result, style 2           |

To add or replace one, crop the region out of the source screenshot and export
WebP at the same budget. Two constraints matter:

- A `compare` entry in `constants/examples.ts` renders a wipe slider, so its
  before and after must share an aspect ratio. Mismatched images make the
  slider crop one of them, which misrepresents the result — use `pair` instead.
- Keep each file well under ~60KB. They are lazy-loaded, but the home gallery
  requests ten of them.

Unlike `public/images/scenes/`, these files _are_ committed: the empty states
depend on them, so a fresh clone has to render correctly without any download
step.
