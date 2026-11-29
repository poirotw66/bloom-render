export interface EvaluationScore {
  score: 2;
  notes: string;
}
export interface TryOnEvaluationManifest {
  v: 1;
  kind: 'synthetic-tryon-evaluation';
  model: string;
  settings: { size: string; quality: string; n: 1; outputFormat: 'png' };
  person: { image: string; sha256: string; synthetic: true; prompt: string };
  cases: {
    id: string;
    title: string;
    titleZh: string;
    materialIds: string[];
    output: { image: string; sha256: string };
    review: {
      status: 'passed';
      publication: 'approved';
      personConsistency: EvaluationScore;
      garmentFidelity: EvaluationScore;
      poseCompliance: EvaluationScore;
      artifacts: EvaluationScore;
      notes?: string;
      reviewer: string;
      reviewedAt: string;
    };
    prompt: string;
  }[];
}
