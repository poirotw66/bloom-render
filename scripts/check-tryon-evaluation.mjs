import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { TRYON_EVALUATION_REGISTRY } from '../constants/tryOnEvaluationRegistry.mjs';
import { generatedImageDimensions } from './generated-image-dimensions.mjs';

export function checkTryOnEvaluation(root, registry = TRYON_EVALUATION_REGISTRY, built = false) {
  const errors = [];
  const directory = path.join(root, built ? 'dist' : 'public');
  const catalog = JSON.parse(
    fs.readFileSync(path.join(root, 'constants/tryOnMaterials.json'), 'utf8'),
  );
  const materials = new Map(catalog.map((item) => [item.id, item]));
  const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
  const fail = (message) => {
    throw Error(message);
  };
  let cases = 0;
  for (const entry of registry) {
    try {
      if (!/^examples\/tryon-evaluation-[a-z0-9-]+\/manifest\.json$/.test(entry.manifest))
        fail('Invalid trusted manifest path');
      const bytes = fs.readFileSync(path.join(directory, entry.manifest));
      if (sha(bytes) !== entry.sha256) fail('Manifest hash differs from reviewed registry');
      const manifest = JSON.parse(bytes.toString());
      const prefix = path.posix.dirname(entry.manifest) + '/';
      if (
        manifest.v !== 1 ||
        manifest.kind !== 'synthetic-tryon-evaluation' ||
        manifest.model !== 'gpt-image-2.6-sunburst' ||
        manifest.person?.synthetic !== true ||
        !manifest.person.prompt?.trim()
      )
        fail('Missing synthetic-input provenance');
      if (
        manifest.settings?.size !== '1024x1024' ||
        manifest.settings?.outputFormat !== 'png' ||
        manifest.settings?.n !== 1 ||
        manifest.settings?.quality !== 'auto'
      )
        fail('Unexpected tested settings');
      function checkImage(image) {
        if (
          typeof image?.image !== 'string' ||
          !image.image.startsWith(prefix) ||
          !/^[a-z0-9-]+\.png$/.test(image.image.slice(prefix.length))
        )
          fail('Invalid public output path');
        const contents = fs.readFileSync(path.join(directory, image.image));
        const dimensions = generatedImageDimensions(contents, 'png');
        if (
          sha(contents) !== image.sha256 ||
          dimensions?.width !== 1024 ||
          dimensions?.height !== 1024
        )
          fail('Reviewed output bytes or dimensions changed');
      }
      checkImage(manifest.person);
      if (
        !manifest.cases?.length ||
        new Set(manifest.cases.map((item) => item.id)).size !== manifest.cases.length
      )
        fail('No reviewed cases or duplicate case IDs');
      for (const item of manifest.cases) {
        if (!item.title?.trim() || !item.titleZh?.trim() || !item.prompt?.trim())
          fail('Missing case description');
        if (
          item.review?.status !== 'passed' ||
          item.review?.publication !== 'approved' ||
          !item.review?.reviewer?.trim() ||
          Number.isNaN(Date.parse(item.review.reviewedAt))
        )
          fail('Unapproved public case');
        for (const key of ['personConsistency', 'garmentFidelity', 'poseCompliance', 'artifacts'])
          if (item.review[key]?.score !== 2 || !item.review[key]?.notes?.trim())
            fail('Public case does not pass the full rubric');
        if (
          item.materialIds?.length !== 2 ||
          materials.get(item.materialIds[0])?.role !== 'clothing' ||
          materials.get(item.materialIds[1])?.role !== 'pose'
        )
          fail('Missing clothing/pose material identities');
        if (item.references?.length !== 2) fail('Missing exact input references');
        for (const [index, reference] of item.references.entries()) {
          const material = materials.get(item.materialIds[index]);
          if (
            reference.id !== material.id ||
            reference.image !== material.image ||
            reference.role !== material.role ||
            sha(fs.readFileSync(path.join(directory, material.image))) !== reference.sha256
          )
            fail('Reference bytes or roles changed');
        }
        checkImage(item.output);
        cases++;
      }
    } catch (error) {
      errors.push(`${entry.manifest}: ${error.message}`);
    }
  }
  return { manifests: registry.length, cases, errors };
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const result = checkTryOnEvaluation(
    root,
    TRYON_EVALUATION_REGISTRY,
    process.argv.includes('--built'),
  );
  if (result.errors.length) {
    console.error(result.errors.join('\n'));
    process.exitCode = 1;
  } else
    console.log(
      `Reviewed try-on cases checked: ${result.manifests} manifests, ${result.cases} cases`,
    );
}
