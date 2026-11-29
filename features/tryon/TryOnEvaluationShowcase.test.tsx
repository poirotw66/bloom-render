// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TryOnEvaluationShowcase } from './TryOnEvaluationShowcase';
import type { TryOnEvaluationManifest } from '../../types/tryOnEvaluation';
vi.mock('../../contexts/LanguageContext', () => ({ useLanguage: () => ({ language: 'en' }) }));
afterEach(cleanup);
function fixture(): TryOnEvaluationManifest {
  const score = { score: 2 as const, notes: 'Unit test observation, never published.' };
  return {
    v: 1,
    kind: 'synthetic-tryon-evaluation',
    model: 'gpt-image-2.6-sunburst',
    settings: { size: '1024x1024', quality: 'auto', n: 1, outputFormat: 'png' },
    person: {
      synthetic: true,
      image: 'examples/tryon-evaluation-test/synthetic-person.png',
      sha256: 'fixture',
      prompt: 'Fictional adult fixture',
    },
    cases: ['one', 'two'].map((id) => ({
      id,
      title: `Case ${id}`,
      titleZh: `案例 ${id}`,
      materialIds:
        id === 'one'
          ? ['outfit-aut-0001', 'pose-full-single-p018']
          : ['outfit-sum-0001', 'walking-study-front-depth'],
      output: { image: `examples/tryon-evaluation-test/${id}.png`, sha256: 'fixture' },
      review: {
        status: 'passed',
        publication: 'approved',
        personConsistency: score,
        garmentFidelity: score,
        poseCompliance: score,
        artifacts: score,
        reviewer: 'Unit fixture',
        reviewedAt: '2026-11-28T00:00:00Z',
      },
      prompt: 'Unit fixture',
    })),
  };
}
describe('reviewed synthetic try-on cases', () => {
  it('discloses synthetic identity, actual model and limitations, and switches complete output images', () => {
    render(<TryOnEvaluationShowcase manifest={fixture()} onApplyRecipe={vi.fn()} />);
    expect(screen.getByText(/person is AI-generated/)).toBeTruthy();
    expect(screen.getByText(/gpt-image-2.6-sunburst/)).toBeTruthy();
    expect(
      screen.getByAltText('Case one, actual try-on test output').getAttribute('src'),
    ).toContain('/one.png');
    fireEvent.change(screen.getByLabelText('Test case'), { target: { value: 'two' } });
    expect(
      screen.getByAltText('Case two, actual try-on test output').getAttribute('src'),
    ).toContain('/two.png');
  });
  it('only applies the selected clothing/pose recipe without a person upload or generation callback', () => {
    const onApplyRecipe = vi.fn();
    render(<TryOnEvaluationShowcase manifest={fixture()} onApplyRecipe={onApplyRecipe} />);
    fireEvent.change(screen.getByLabelText('Test case'), { target: { value: 'two' } });
    fireEvent.click(screen.getByRole('button', { name: 'Use these references' }));
    expect(onApplyRecipe).toHaveBeenCalledExactlyOnceWith({
      v: 1,
      kind: 'tryon',
      materialIds: ['outfit-sum-0001', 'walking-study-front-depth'],
      settings: {
        background: 'studio',
        style: 'original',
        outputSize: '1K',
        aspectRatio: '1:1',
        quantity: 1,
        keepBackground: true,
        keepPose: false,
      },
    });
    expect(screen.queryByLabelText(/upload/i)).toBeNull();
  });
  it('respects the disabled workspace while allowing case inspection', () => {
    const onApplyRecipe = vi.fn();
    render(<TryOnEvaluationShowcase manifest={fixture()} onApplyRecipe={onApplyRecipe} disabled />);
    fireEvent.click(screen.getByRole('button', { name: 'Use these references' }));
    expect(onApplyRecipe).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Test case'), { target: { value: 'two' } });
    expect(screen.getByAltText('Case two, actual try-on test output')).toBeTruthy();
  });
});
