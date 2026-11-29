# Clothing discovery metadata

The material library and try-on picker share source season, color, style/detail,
and source occasion filters. Values within one material are alternatives: an
outfit tagged blue and white matches either color. Different active filters
combine with AND. An empty filter includes all references; **Unspecified**
selects references without a recorded value for that field. Filtering does not
change basket contents or the exact pose reference already selected.

The finite bilingual vocabulary and matching rules live in
[`clothingDiscoveryRules.mjs`](../constants/clothingDiscoveryRules.mjs). The
separate generated [`clothingDiscovery.json`](../constants/clothingDiscovery.json)
records each clothing ID's arrays, exact matched text, catalog field, and
`text-<facet>-<value>` rule ID. The reviewed catalog, images, generation manifests,
and existing role/category metadata stay unchanged. No upstream image or API
request is involved in producing these tags.

Only explicit catalog words produce tags. Source season is a research grouping,
not a claim that a garment is suitable only for that climate. Colors can describe
named accessories as well as garments; they are not dominant colors measured
from image pixels. Styles/details describe named materials, cuts or patterns,
such as denim, lace, knit and pleats. A skirt does not imply formal wear, and a
jacket does not imply office use. Unstated seasons, looks and occasions remain
empty arrays. Source occasion **Party** is supported by explicit party wording;
no casual or office suggestions are inferred.

At the 1,502-reference catalog checkpoint, all **1,292 clothing references**,
including **1,214 coordinated garment sets**, have an entry. The JSON includes the current
coverage counts, regenerated together with the entries.

| Field           | Explicitly tagged | Unspecified |
| --------------- | ----------------: | ----------: |
| Source season   |               967 |         325 |
| Color           |             1,255 |          37 |
| Style/detail    |             1,037 |         255 |
| Source occasion |                49 |       1,243 |

These are text-coverage counts, not an assessment of generation quality or
climate suitability. The 49 source occasion tags are Party. Empty categories
stay available in the vocabulary so future explicitly described materials can
use them without changing the UI contract.

Regenerate after changing catalog descriptions:

```sh
node scripts/generate-clothing-discovery.mjs
node scripts/generate-clothing-discovery.mjs --check
```

The check rebuilds expected entries and coverage from the current catalog. It
rejects unknown IDs, missing IDs, unsupported tags, altered evidence, stale
coverage and unrecorded text edits. Build runs the same check. It never rewrites
metadata automatically, so a changed catalog requires an explicit regeneration.

The full metadata module is imported by material browsing surfaces, not the
application shell. Its data is not used to authorize assets; the existing
manifest/metadata registry and source/CSP checks still govern image provenance.
