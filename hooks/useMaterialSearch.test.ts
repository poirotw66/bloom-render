// @vitest-environment jsdom
import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { useMaterialSearch } from './useMaterialSearch';
import { createMaterialSearchIndex, type SearchRequest } from '../utils/materialSearchIndex';

afterEach(() => vi.unstubAllGlobals());

describe('material worker search', () => {
  it('uses AND matching across normalized English and Chinese', () => {
    const search = createMaterialSearchIndex([
      ['oxford', 'Oxford 白色'],
      ['navy', 'Navy 海軍藍'],
    ]);
    expect(search('  ＯＸＦＯＲＤ  白色 ').ids).toEqual(['oxford']);
    expect(search('Oxford 海軍藍').ids).toEqual([]);
  });
  it('defers worker startup, indexes once, ignores late replies and terminates', () => {
    const requests: SearchRequest[] = [];
    const terminate = vi.fn();
    let reply: (query: string, ids: string[]) => void;
    class Worker {
      onmessage?: (event: unknown) => void;
      terminate = terminate;
      postMessage(message: SearchRequest) {
        requests.push(message);
        reply = (query, ids) => this.onmessage?.({ data: { query, ids } });
      }
    }
    vi.stubGlobal('Worker', Worker);
    const { result, rerender, unmount } = renderHook(useMaterialSearch, { initialProps: '' });
    expect(requests).toHaveLength(0);
    rerender('first');
    rerender('second');
    expect(requests[0].rows?.length).toBeGreaterThan(1000);
    expect(requests[1].rows).toBeUndefined();
    act(() => reply('second', ['b']));
    act(() => reply('first', ['a']));
    expect(result.current).toEqual(new Set(['b']));
    rerender('');
    expect(result.current).toBeNull();
    unmount();
    expect(terminate).toHaveBeenCalledOnce();
  });
  it('falls back locally when worker creation is blocked', () => {
    vi.stubGlobal(
      'Worker',
      class {
        constructor() {
          throw Error('blocked');
        }
      },
    );
    const { result } = renderHook(() => useMaterialSearch('ＯＸＦＯＲＤ 白色'));
    expect(result.current?.has('white-oxford-shirt')).toBe(true);
  });
});
