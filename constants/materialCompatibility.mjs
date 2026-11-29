/** Unmarked references retain the existing single-person behavior. */
/** @param {{role:string,subjectCount?:number}} material */
export function isTwoPersonPose(material) {
  return material.role === 'pose' && material.subjectCount === 2;
}

/** @param {{role:string,subjectCount?:number}} material */
export function supportsSinglePersonTryOn(material) {
  return !isTwoPersonPose(material);
}
