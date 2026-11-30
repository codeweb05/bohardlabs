import {act, renderHook} from '@testing-library/react';
import {afterEach, describe, expect, it, vi} from 'vitest';

import {PAGE_CROSSING_TIMEOUT_MS} from './rowDetailMath';
import {useRowDetail, type RowDetailRow, type UseRowDetailOptions} from './useRowDetail';

interface Person {
  readonly id: string;
  readonly name: string;
}

function page(ids: readonly string[], suffix = ''): RowDetailRow<Person>[] {
  return ids.map((id) => ({id, original: {id, name: `${id}${suffix}`}}));
}

const BASE: UseRowDetailOptions<Person> = {
  enabled: true,
  rows: page(['a', 'b']),
  pageIndex: 0,
  pageSize: 2,
  total: 4,
  manual: false,
  hasRowId: true,
  loading: false,
  error: false,
  queryKey: '',
  setPageIndex: () => {},
};

function setup(overrides: Partial<UseRowDetailOptions<Person>> = {}) {
  const setPageIndex = vi.fn();
  const initialProps: UseRowDetailOptions<Person> = {...BASE, setPageIndex, ...overrides};
  const utils = renderHook((props: UseRowDetailOptions<Person>) => useRowDetail(props), {initialProps});
  let props = initialProps;
  const update = (next: Partial<UseRowDetailOptions<Person>>) => {
    props = {...props, ...next};
    utils.rerender(props);
  };
  const detail = () => utils.result.current;
  const open = (id: string) =>
    act(() => {
      const row = props.rows.find((candidate) => candidate.id === id);
      if (row) detail().open(row);
    });
  return {setPageIndex, update, detail, open};
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('useRowDetail', () => {
  it('starts closed', () => {
    const {detail} = setup();
    expect(detail().current).toBeNull();
    expect(detail().canNext).toBe(false);
  });

  it('hands back the same result when the parent re-renders with nothing new', () => {
    const {detail, open, update} = setup();
    open('a');
    const before = detail();
    update({});
    expect(detail()).toBe(before);
  });

  it('tracks the open row by id across a refetch that replaces every object', () => {
    const {detail, open, update} = setup();
    open('b');
    const fresh = page(['b', 'a'], ' (fresh)');
    update({rows: fresh});
    expect(detail().current).toEqual({id: 'b', row: fresh[0]?.original, index: 1});
  });

  it('keeps the last copy when a refetch drops the open row, with no index', () => {
    const {detail, open, update} = setup();
    open('a');
    const fresh = page(['a', 'b'], ' (fresh)');
    update({rows: fresh});
    update({rows: page(['b'])});
    expect(detail().current).toEqual({id: 'a', row: fresh[0]?.original, index: null});
    expect(detail().canNext).toBe(false);
    expect(detail().canPrevious).toBe(false);
  });

  it('closes when the user changes filters, search or sort', () => {
    const {detail, open, update} = setup();
    open('a');
    update({queryKey: 'q=acme'});
    expect(detail().current).toBeNull();
  });

  it('closes on request', () => {
    const {detail, open} = setup();
    open('a');
    act(() => detail().close());
    expect(detail().current).toBeNull();
  });

  it('steps within the page', () => {
    const {detail, open} = setup();
    open('a');
    expect(detail().canPrevious).toBe(false);
    act(() => detail().step('next'));
    expect(detail().current?.id).toBe('b');
    expect(detail().current?.index).toBe(2);
    act(() => detail().step('previous'));
    expect(detail().current?.id).toBe('a');
  });

  it('does not step past the first or the last row of the list', () => {
    const {detail, open, setPageIndex} = setup({total: 2});
    open('a');
    act(() => detail().step('previous'));
    expect(detail().current?.id).toBe('a');
    open('b');
    expect(detail().canNext).toBe(false);
    act(() => detail().step('next'));
    expect(detail().current?.id).toBe('b');
    expect(setPageIndex).not.toHaveBeenCalled();
  });

  it('crosses into the next page in client mode, and back', () => {
    const {detail, open, setPageIndex, update} = setup();
    open('b');
    act(() => detail().step('next'));
    expect(setPageIndex).toHaveBeenLastCalledWith(1);
    update({pageIndex: 1, rows: page(['c', 'd'])});
    expect(detail().current).toMatchObject({id: 'c', index: 3});

    act(() => detail().step('previous'));
    expect(setPageIndex).toHaveBeenLastCalledWith(0);
    update({pageIndex: 0, rows: page(['a', 'b'])});
    expect(detail().current).toMatchObject({id: 'b', index: 2});
  });

  it('crosses into the next server page and opens its first row when data arrives', () => {
    const {detail, open, update} = setup({manual: true});
    open('b');
    act(() => detail().step('next'));
    // The old rows stay on screen under the new page while it loads.
    update({pageIndex: 1, loading: true});
    expect(detail().current).toMatchObject({id: 'b', index: 2});
    update({loading: false});
    expect(detail().current).toMatchObject({id: 'b', index: 2});
    update({rows: page(['c', 'd'])});
    expect(detail().current).toMatchObject({id: 'c', index: 3});
    expect(detail().pending).toBe(false);
  });

  it('disables prev and next while a page is pending', () => {
    const {detail, open} = setup({manual: true});
    open('b');
    act(() => detail().step('next'));
    expect(detail().pending).toBe(true);
    expect(detail().canNext).toBe(false);
    expect(detail().canPrevious).toBe(false);
  });

  it('lets the user step again when the next page never arrives', () => {
    vi.useFakeTimers();
    const {detail, open} = setup({manual: true});
    open('b');
    act(() => detail().step('next'));
    act(() => vi.advanceTimersByTime(PAGE_CROSSING_TIMEOUT_MS));
    expect(detail().pending).toBe(false);
    expect(detail().current?.id).toBe('b');
    expect(detail().canNext).toBe(true);
  });

  it('stays on the current row and disables next when the next page fails', () => {
    const {detail, open, update} = setup({manual: true});
    open('b');
    act(() => detail().step('next'));
    update({pageIndex: 1, error: true});
    expect(detail().current).toMatchObject({id: 'b', index: 2});
    expect(detail().canNext).toBe(false);
    expect(detail().canPrevious).toBe(true);
  });

  it('warns once in development in server mode without getRowId', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const {update} = setup({manual: true, hasRowId: false});
    update({rows: page(['c'])});
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.[0]).toContain('getRowId');
  });

  it('does not warn with getRowId, in client mode, or with no panel', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    setup({manual: true});
    setup({hasRowId: false});
    setup({enabled: false, manual: true, hasRowId: false});
    expect(warn).not.toHaveBeenCalled();
  });
});
