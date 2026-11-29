import encoded from './materialIdentityData.json';
import type { TryOnMaterial } from './tryOnMaterials';

type Identity = Pick<TryOnMaterial, 'id' | 'role' | 'subjectCount'>;
/** Front-coded IDs remove repeated prefixes while preserving catalog order and roles. */
let previous = '';
export const TRYON_MATERIAL_IDENTITIES: Identity[] = (encoded ? encoded.split('\n') : []).map(
  (line) => {
    const separator = line.indexOf(':');
    const prefix = parseInt(line.slice(0, separator), 36);
    const code = Number(line[separator + 1]);
    const suffix = line.slice(separator + 2);
    if (
      separator < 1 ||
      !Number.isInteger(prefix) ||
      prefix < 0 ||
      prefix > previous.length ||
      typeof suffix !== 'string' ||
      ![0, 1, 2, 3].includes(code)
    )
      throw new Error('Invalid compact material identity data.');
    const id = previous.slice(0, prefix) + suffix;
    previous = id;
    return {
      id,
      role: code === 0 ? 'clothing' : code === 2 ? 'lighting' : 'pose',
      ...(code === 3 ? { subjectCount: 2 as const } : {}),
    };
  },
);
