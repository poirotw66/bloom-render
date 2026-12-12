# Quality & series

Open `/quality`. Local comparison accepts up to 24 results on one wall. Add up to four reference images before importing results. Weights of zero exclude a reference. The remaining weights scale color and texture comparisons and become relative priorities in generation instructions. Providers may interpret these instructions differently.

## Reviewing results

The local score uses a canvas sample with a 192-pixel long side. It combines exposure (35% unclipped pixels), edge detail (35%) and composition (30% edge distribution and framing). A flat background, intentional grain or a tightly cropped subject can affect the recommendation. Color and texture overlap uses three channel histograms and a gradient histogram. For outfit comparisons, garment overlap contributes 20% of the final local score.

These signals cannot verify identity, anatomy, lettering or exact garment fidelity. Use the comparison slider to review face details, hands, garment seams, patterns, markings and labels. The optional Gemini review sends the selected result, its active references and any garment to Gemini only when requested. It provides visual continuity and defect notes, with half the reviewed score coming from the model. It can miss defects or misread details. Compare results reviewed under the same conditions. Review uses a separate Gemini text request outside the image budget and requires a model that can return text.

## Generating a series

- **Outfit comparison** creates one image per garment, up to eight. The final reference in each request is the garment.
- **Portrait series** and **Product scenes** create one image per non-empty scene line, up to twelve.
- **Model benchmark** sends the same description and selected views to each explicitly chosen model. At least two models with configured keys are required. Each request uses only its own provider key. Choose a resolution supported by every selected model. Some models support only approximate aspect ratios.
- **Prompt versions** stores up to 50 manually saved prompt and exclusion pairs in browser storage. Restore or delete versions in the series form or the generation prompt editor. Exclusions become text instructions.

Generation is sequential. The wall shows time, reported image cost when available, estimates otherwise, and unknown prices separately. Exported benchmark JSON contains measurements and model IDs without images, file names, keys, prompts or generated review prose. The wall itself is temporary. Generated images and their associated references go to normal local history. Review reference privacy before exporting history.

## Timeouts and retries

The generation gateway checks the provider catalog, resolution, masks and reference count before sending images. Each request defaults to a 120-second timeout. Series can choose 60, 120, 240 or 360 seconds. The application retries billable generation only after an explicit HTTP 429 rejection. Non-billable downloads retain their retry path. A timeout stops the browser wait even if the operation ignores cancellation.

A unique request ID identifies one output. Concurrent calls for that output share the same job. Conflicting payloads and previously settled IDs are rejected for five minutes in the current page. Distinct variations have separate IDs. When a series stops, retrying unchanged inputs skips successful outputs. Changing the inputs starts a new series. Browser cancellation, a timeout or an ambiguous network error cannot guarantee a provider stopped work. Check provider usage before explicitly resubmitting. No client-side safeguard can guarantee exactly-once billing after a reload.
