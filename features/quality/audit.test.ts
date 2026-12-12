// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { reviewImage } from './audit';
import { measure } from './analysis';
import { DEFAULT_MODEL } from '../../constants/models';

const generateContent = vi.fn();
vi.mock('@google/genai', () => ({
  GoogleGenAI: class {
    models = { generateContent };
  },
}));
const file = (name: string) => new File([name], name + '.png', { type: 'image/png' });
const row = {
  file: file('result'),
  references: [{ file: file('front'), weight: 90 }],
  garment: file('shirt'),
  label: 'internal',
  metrics: measure(new Uint8ClampedArray([4, 4, 4, 255]), 1, 1),
};

describe('visual audit', () => {
  it('rejects a non-Gemini provider before loading attachments', async () => {
    await expect(reviewImage(row, false, { provider: 'openai', apiKey: 'mock' })).rejects.toThrow(
      'error.optimize_prompt_gemini_only',
    );
    expect(generateContent).not.toHaveBeenCalled();
  });
  it('submits the result before views and garment and requests text-only checks', async () => {
    localStorage.setItem('bloom_compression_enabled', 'false');
    const audit = {
      face: 'ok',
      hands: 'hidden',
      composition: 'ok',
      consistency: 'ok',
      preservation: 'ok',
      score: 74,
    };
    generateContent.mockResolvedValueOnce({ text: JSON.stringify(audit) });
    const result = await reviewImage(row, false, {
      provider: 'gemini',
      apiKey: 'mock',
      model: DEFAULT_MODEL,
    });
    expect(result).toEqual(audit);
    const call = generateContent.mock.calls[0][0];
    expect(call.config.responseModalities).toEqual(['TEXT']);
    const parts = call.contents.parts;
    expect(
      parts.slice(0, 3).map((part: { inlineData: { data: string } }) => atob(part.inlineData.data)),
    ).toEqual(['result', 'front', 'shirt']);
    expect(parts[3].text).toContain('priorities [90]');
    expect(parts[3].text).not.toContain('internal');
  });
});
