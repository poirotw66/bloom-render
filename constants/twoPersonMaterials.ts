/** @license SPDX-License-Identifier: MIT */
import materials from './twoPersonMaterials.json';
import type { TryOnMaterial } from './tryOnMaterials';
import { isTwoPersonPose } from './materialCompatibility.mjs';

// Derived from the canonical catalog and checked before every build.
if (!materials.every(isTwoPersonPose)) throw new Error('Invalid two-person catalog.');
export const TWO_PERSON_MATERIALS = materials as TryOnMaterial[];
