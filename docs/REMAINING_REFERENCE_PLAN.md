# Remaining reference proposal

The 2026-11-29 text review covers all 529 outstanding source rows. The completed
1,166 source subjects and 1,278 catalog entries remain unchanged. This proposal
was approved on 2026-11-29 for 271 new images with a US$20 ceiling. Of those, 224 images are reviewed and integrated. Generation is stopped by
`credit_balance_exhausted`; 45 subjects await generation, one pose awaits a
quality correction and one API safety refusal is retained without retry. The
original US$20 authorization remains valid; see the machine-readable
[generation progress](reference-generation-progress.json).

| Proposed handling                                               | Source rows |
| --------------------------------------------------------------- | ----------: |
| New original images                                             |         271 |
| Exact English topic duplicates within the proposal              |         128 |
| Exact English topic matches to existing catalog subjects        |           2 |
| Two-person workflow and presentation scope to define separately |          55 |
| Other pose presentation scope to define separately              |          73 |
| Total reviewed                                                  |         529 |

The proposed 271 new images comprise 211 clothing flat lays and 60 neutral
pose studies. Clothing includes adult-sized loungewear, underwear, dresses,
skirts and coordinated accessories, with no person or mannequin. Pose studies
use one faceless adult-proportioned mannequin in an opaque gray bodysuit.
Source category flags and original topics remain in the local review; they do
not replace item-level assessment of the proposed output.

Duplicate matching uses kind and exact English topic, ignoring case and repeated
whitespace only. It does not compare upstream images or establish that their
contents are identical. The 130 reuse suggestions require approval and reference
verification before changing source completion states. No duplicate is silently
marked complete, and no upstream image is downloaded or supplied to generation.

The first-attempt planning estimate is US$12.74021 using the same conservative
calculation as the completed 166-item run. A new US$20 ceiling was approved to
allow retries and corrections. This is not current invoiced usage. The previous
US$15 authorization covered exactly the completed 166 subjects; its unused
allowance is not treated as approval for this different list.

Review artifacts remain local under
`output/imagegen/remaining-529-review-2026-11-29/`:

- `REVIEW.md`: every outstanding source row and proposed handling.
- `topic-review.json`: original topics, source flags, duplicate mappings and reasons.
- `proposed-plan.json`: the exact 271 proposed prompts and generation settings.
- `plan-sha256.txt`: the proposal digest for binding a later approval.
- `review-summary.json`: counts and pending approval state.

These proposal artifacts are preserved unchanged. The authorization, approved
proposal copy, mutable execution plan, budget ledger, reviewed PNG originals
and WebP derivatives live separately in
`output/imagegen/remaining-271-2026-11-29/`.

Execution uses the established budget reservation, API batch generation,
visual review, original PNG retention, WebP fidelity check, trusted manifest
integration and source inventory reconciliation procedure. Proposed generation
keeps the previously used model and 1024px medium-quality settings. Future pose
metadata must describe the reviewed output and actual camera, with no claim of
measured depth or paired line art. Retain the MIT notice and all existing assets.
