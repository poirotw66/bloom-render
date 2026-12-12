// @vitest-environment jsdom
/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import type { ReactNode } from 'react';
import { act, cleanup, renderHook } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runImageGeneration } from '../../services/gemini/runImageGeneration';
import { useMultiPerson } from './useMultiPerson';
import * as viralTemplateHelpers from '../../utils/applyViralTemplate';
import { getViralTemplateById, type ViralTemplate } from '../../constants/viralTemplates';
import { materialFile } from '../../utils/materialFile';

vi.mock('../../constants/twoPersonMaterials', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../constants/twoPersonMaterials')>();
  const pose = actual.TWO_PERSON_MATERIALS.find((item) => item.role === 'pose')!;
  return {
    ...actual,
    TWO_PERSON_MATERIALS: [
      ...actual.TWO_PERSON_MATERIALS,
      { ...pose, id: 'fixture-two-person-pose', subjectCount: 2 },
    ],
  };
});
// The draft hook owns a separate autosave interval unrelated to generation timers.
vi.mock('../../hooks/useStudioDraft', () => ({ useStudioDraft: vi.fn() }));
vi.mock('../../utils/materialFile', () => ({ materialFile: vi.fn() }));

vi.mock('../../services/gemini/runImageGeneration', () => ({ runImageGeneration: vi.fn() }));
vi.mock('../../hooks/useDemoSampleInput', () => ({ useDemoSampleFiles: () => undefined }));
vi.mock('../../contexts/LanguageContext', () => ({
  useLanguage: () => ({ t: (key: string) => key }),
}));
const providerSettings = vi.hoisted(() => ({ apiKey: 'mock-key-not-used' }));
vi.mock('../../contexts/SettingsContext', () => ({
  useSettings: () => ({
    imageProvider: 'gemini',
    effectiveModel: 'image-model',
    effectiveApiKey: providerSettings.apiKey,
    isDemoMode: false,
  }),
}));
vi.mock('../../utils/viralFavorites', () => ({ pushViralRecent: vi.fn() }));

function deferred<T = string>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function mount(path = '/multi-person') {
  const hook = renderHook(() => useMultiPerson(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <MemoryRouter initialEntries={[path]}>{children}</MemoryRouter>
    ),
  });
  act(() => {
    hook.result.current.addFiles([
      new File(['first'], 'first.png', { type: 'image/png' }),
      new File(['second'], 'second.png', { type: 'image/png' }),
    ]);
  });
  return hook;
}

// The public API starts a cancellable run and returns immediately. Wait only
// for deferred code, never for the provider response controlled by each test.
async function startGeneration(result: ReturnType<typeof mount>['result']) {
  await act(async () => {
    result.current.generate();
    await vi.dynamicImportSettled();
  });
}

beforeEach(() => {
  providerSettings.apiKey = 'mock-key-not-used';
  vi.useFakeTimers();
  vi.mocked(runImageGeneration).mockReset();
  vi.mocked(materialFile).mockReset();
  vi.spyOn(viralTemplateHelpers, 'loadViralTemplate').mockImplementation(async (id) =>
    getViralTemplateById(id),
  );
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('multi-person generation lifecycle', () => {
  it('explains missing credentials before enabling a paid generation', async () => {
    providerSettings.apiKey = '';
    const { result } = mount();
    expect(result.current.hasApiKey).toBe(false);
    expect(result.current.canGenerate).toBe(false);
    await startGeneration(result);
    expect(runImageGeneration).not.toHaveBeenCalled();
    expect(result.current.error).toBe('multi_person.error_need_key');
  });

  it.each(['replace', 'move', 'remove', 'add', 'style'] as const)(
    'invalidates prior output and all versions when the draft changes: %s',
    async (edit) => {
      vi.mocked(runImageGeneration).mockResolvedValueOnce('old-output');
      const { result } = mount();
      await startGeneration(result);
      expect(result.current.versions).toEqual(['old-output']);
      const first = result.current.files[0];
      const replacement = new File(['replacement'], 'replacement.png', { type: 'image/png' });
      act(() => {
        if (edit === 'replace') result.current.replaceAt(1, replacement);
        if (edit === 'move') result.current.move(1, -1);
        if (edit === 'remove') result.current.removeAt(1);
        if (edit === 'add') result.current.addFiles([replacement]);
        if (edit === 'style') result.current.setTemplateId('graduation-group');
      });
      expect(result.current.resultUrl).toBeNull();
      expect(result.current.versions).toEqual([]);
      expect(result.current.canRegenerate).toBe(false);
      act(() => result.current.selectVersion(0));
      expect(result.current.resultUrl).toBeNull();
      if (edit === 'replace') expect(result.current.files).toEqual([first, replacement]);
    },
  );

  it('keeps results for no-op changes and rejects non-image replacements without changing portraits', async () => {
    vi.mocked(runImageGeneration).mockResolvedValueOnce('kept');
    const { result } = mount();
    await startGeneration(result);
    const files = result.current.files;
    act(() => {
      result.current.setTemplateId(result.current.templateId);
      result.current.move(0, -1);
      result.current.replaceAt(1, new File(['text'], 'notes.txt', { type: 'text/plain' }));
    });
    expect(result.current.files).toBe(files);
    expect(result.current.resultUrl).toBe('kept');
    expect(result.current.versions).toEqual(['kept']);
  });

  it('preserves existing extra portraits when a paired pose is selected and blocks generation until extras are removed', async () => {
    const { result } = mount();
    act(() => result.current.addFiles([new File(['third'], 'third.png', { type: 'image/png' })]));
    act(() => result.current.setPoseId('fixture-two-person-pose'));
    expect(result.current.files).toHaveLength(3);
    expect(result.current.canGenerate).toBe(false);
    await startGeneration(result);
    expect(runImageGeneration).not.toHaveBeenCalled();
    expect(materialFile).not.toHaveBeenCalled();
    act(() => result.current.removeAt(2));
    expect(result.current.canGenerate).toBe(true);
    expect(result.current.files.map((file) => file.name)).toEqual(['first.png', 'second.png']);
  });

  it('sends exactly two ordered identities and the separate pose file, preserving the pose on reload', async () => {
    const poseFile = new File(['reviewed-pose-bytes'], 'pair.webp', { type: 'image/webp' });
    vi.mocked(materialFile).mockResolvedValueOnce(poseFile);
    vi.mocked(runImageGeneration).mockResolvedValueOnce('paired-result');
    const { result } = mount('/multi-person?pose=fixture-two-person-pose');
    expect(result.current.selectedPose?.subjectCount).toBe(2);
    expect(result.current.max).toBe(2);
    act(() => result.current.move(1, -1));
    await startGeneration(result);
    const call = vi.mocked(runImageGeneration).mock.calls[0][0];
    expect(call.images).toEqual([result.current.files[0], result.current.files[1], poseFile]);
    expect(result.current.files[0].name).toBe('second.png');
    expect(call.prompt).toContain('Images 1 and 2 are the only identity portraits');
    expect(call.prompt).toContain('leftmost reference figure');
    expect(result.current.resultUrl).toBe('paired-result');
  });

  it('blocks invalid pose links and requires exactly two portraits before any provider request', async () => {
    const { result } = mount('/multi-person?pose=missing-pose');
    expect(result.current.canGenerate).toBe(false);
    await startGeneration(result);
    expect(runImageGeneration).not.toHaveBeenCalled();
    act(() => result.current.setPoseId('fixture-two-person-pose'));
    act(() => result.current.removeAt(0));
    expect(result.current.canGenerate).toBe(false);
    await startGeneration(result);
    expect(runImageGeneration).not.toHaveBeenCalled();
    expect(result.current.files).toHaveLength(1);
  });
  it('does not call the provider when cancelled while template prompts are loading', async () => {
    const pending = deferred<ViralTemplate | undefined>();
    vi.mocked(viralTemplateHelpers.loadViralTemplate).mockReturnValueOnce(pending.promise);
    const { result } = mount();
    await startGeneration(result);
    expect(result.current.loading).toBe(true);
    act(() => result.current.cancel());
    await act(async () => pending.resolve(getViralTemplateById('couple-portrait')));
    expect(runImageGeneration).not.toHaveBeenCalled();
    expect(result.current.loading).toBe(false);
    expect(result.current.cancelled).toBe(true);
    expect(result.current.resultUrl).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('aborts and stops progress immediately when cancelled without claiming completion', async () => {
    const pending = deferred();
    vi.mocked(runImageGeneration).mockReturnValue(pending.promise);
    const { result } = mount();
    await startGeneration(result);
    const signal = vi.mocked(runImageGeneration).mock.calls[0][0].settings?.abortSignal;
    expect(signal?.aborted).toBe(false);
    expect(result.current.loading).toBe(true);

    act(() => {
      vi.advanceTimersByTime(500);
      result.current.cancel();
    });
    expect(signal?.aborted).toBe(true);
    expect(result.current.loading).toBe(false);
    expect(result.current.cancelled).toBe(true);
    expect(result.current.progress).toBeLessThan(100);
    expect(vi.getTimerCount()).toBe(0);

    await act(async () => pending.resolve('late-image'));
    expect(result.current.resultUrl).toBeNull();
    expect(result.current.versions).toEqual([]);
  });

  it('aborts on unmount and ignores a provider that later resolves', async () => {
    const pending = deferred();
    vi.mocked(runImageGeneration).mockReturnValue(pending.promise);
    const { result, unmount } = mount();
    await startGeneration(result);
    const signal = vi.mocked(runImageGeneration).mock.calls[0][0].settings?.abortSignal;
    unmount();
    expect(signal?.aborted).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
    await act(async () => pending.resolve('late-image'));
    expect(result.current.resultUrl).toBeNull();
  });

  it('ignores stale completion without stopping a newer run and prevents duplicate starts', async () => {
    const first = deferred();
    const second = deferred();
    vi.mocked(runImageGeneration)
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);
    const { result } = mount();
    await act(async () => {
      result.current.generate();
      result.current.generate();
      result.current.regenerate();
    });
    expect(runImageGeneration).toHaveBeenCalledTimes(1);
    act(() => result.current.cancel());
    await startGeneration(result);
    expect(runImageGeneration).toHaveBeenCalledTimes(2);
    expect(result.current.cancelled).toBe(false);

    await act(async () => first.resolve('stale'));
    expect(result.current.loading).toBe(true);
    expect(result.current.resultUrl).toBeNull();
    expect(vi.getTimerCount()).toBe(1);

    await act(async () => second.resolve('current'));
    expect(result.current.loading).toBe(false);
    expect(result.current.resultUrl).toBe('current');
    expect(result.current.versions).toEqual(['current']);
    expect(result.current.progress).toBe(100);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('keeps completed results and versions when a regeneration is cancelled', async () => {
    const pending = deferred();
    vi.mocked(runImageGeneration)
      .mockResolvedValueOnce('completed')
      .mockReturnValueOnce(pending.promise);
    const { result } = mount();
    await startGeneration(result);
    expect(result.current.resultUrl).toBe('completed');
    act(() => result.current.regenerate());
    expect(result.current.progress).toBe(0);
    act(() => result.current.cancel());
    await act(async () => pending.resolve('cancelled-version'));
    expect(result.current.resultUrl).toBe('completed');
    expect(result.current.versions).toEqual(['completed']);
    expect(result.current.activeVersion).toBe(0);
    expect(result.current.progress).toBe(0);
  });

  it('does not change files, template or selected version during a request', async () => {
    const pending = deferred();
    vi.mocked(runImageGeneration)
      .mockResolvedValueOnce('version-one')
      .mockResolvedValueOnce('version-two')
      .mockReturnValueOnce(pending.promise);
    const { result } = mount();
    await startGeneration(result);
    await act(async () => result.current.regenerate());
    const files = result.current.files;
    const templateId = result.current.templateId;
    act(() => {
      result.current.regenerate();
      result.current.removeAt(0);
      result.current.move(0, 1);
      result.current.addFiles([new File(['third'], 'third.png', { type: 'image/png' })]);
      result.current.setTemplateId('graduation-group');
      result.current.selectVersion(0);
    });
    expect(result.current.files).toBe(files);
    expect(result.current.templateId).toBe(templateId);
    expect(result.current.activeVersion).toBe(1);
    expect(result.current.resultUrl).toBe('version-two');
    act(() => result.current.cancel());
    await act(async () => pending.resolve('ignored'));
  });

  it('stops its timer after a real failure and permits a later successful run', async () => {
    vi.mocked(runImageGeneration)
      .mockRejectedValueOnce(new Error('error.quota_exceeded'))
      .mockResolvedValueOnce('retry-success');
    const { result } = mount();
    await startGeneration(result);
    expect(result.current.error).toBe('error.quota_exceeded');
    expect(result.current.progress).toBe(0);
    expect(result.current.loading).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
    await startGeneration(result);
    expect(result.current.resultUrl).toBe('retry-success');
    expect(result.current.error).toBeNull();
  });
});
