import encoded from './materialIdentityData.json';
import type { TryOnMaterial } from './tryOnMaterials';

type Identity = Pick<TryOnMaterial, 'id' | 'role' | 'subjectCount'>;
/** Decode the ordered series references produced by generate-material-identity-data. */
function decodeIdentities(): Identity[] {
  const result: Identity[] = [];
  let literal = 0;
  const previous: number[] = [];
  for (let offset = 0; offset < encoded.sequence.length; offset++) {
    const token = encoded.sequence[offset];
    if (token === '-') {
      result.push(encoded.literals[literal++] as Identity);
      continue;
    }
    const jump = token === '~';
    const index = parseInt(jump ? encoded.sequence[++offset] : token, 36);
    const { prefix, width, ...metadata } = encoded.series[index];
    const number = jump
      ? parseInt(encoded.sequence.slice(offset + 1, offset + 3), 36)
      : previous[index] + 1;
    if (jump) offset += 2;
    previous[index] = number;
    result.push({ id: prefix + String(number).padStart(width, '0'), ...metadata } as Identity);
  }
  return result;
}

export const TRYON_MATERIAL_IDENTITIES = decodeIdentities();
