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
  rows: page(['a', 'b']),
  pageIndex: 0,
  rowsBefore: (pageIndex) => pageIndex * 2,
  total: 4,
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
    const {detail, open, update} = setup();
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
    const {detail, open} = setup();
    open('b');
    act(() => detail().step('next'));
    expect(detail().pending).toBe(true);
    expect(detail().canNext).toBe(false);
    expect(detail().canPrevious).toBe(false);
  });

  it('lets the user step again when the next page never arrives', () => {
    vi.useFakeTimers();
    const {detail, open} = setup();
    open('b');
    act(() => detail().step('next'));
    act(() => {
      vi.advanceTimersByTime(PAGE_CROSSING_TIMEOUT_MS);
    });
    expect(detail().pending).toBe(false);
    expect(detail().current?.id).toBe('b');
    expect(detail().canNext).toBe(true);
  });

  it('stays on the current row and disables next when the next page fails', () => {
    const {detail, open, update} = setup();
    open('b');
    act(() => detail().step('next'));
    update({pageIndex: 1, error: true});
    expect(detail().current).toMatchObject({id: 'b', index: 2});
    expect(detail().canNext).toBe(false);
    expect(detail().canPrevious).toBe(true);
  });

  describe('controlled by the app', () => {
    it('opens on the id it is given, on the page', () => {
      const {detail} = setup({controlledId: 'b'});
      expect(detail().current).toEqual({id: 'b', row: {id: 'b', name: 'b'}, index: 2});
    });

    it('opens on the record it is given for an id not on the page, without an index or steps', () => {
      const {detail} = setup({controlledId: 'z', fallbackRow: {id: 'z', name: 'Zed'}});
      expect(detail().current).toEqual({id: 'z', row: {id: 'z', name: 'Zed'}, index: null});
      expect(detail().canNext).toBe(false);
      expect(detail().canPrevious).toBe(false);
    });

    it('waits for a row not on the page until the page or the record brings it, and says nothing meanwhile', () => {
      const onChange = vi.fn();
      const {detail, update} = setup({controlledId: 'c', onChange});
      expect(detail().current).toBeNull();
      update({rows: page(['c', 'd']), pageIndex: 1});
      expect(detail().current).toMatchObject({id: 'c', index: 3});

      update({controlledId: 'z'});
      expect(detail().current).toBeNull();
      update({fallbackRow: {id: 'z', name: 'Zed'}});
      expect(detail().current).toMatchObject({id: 'z', index: null});
      expect(onChange).not.toHaveBeenCalled();
    });

    it('follows each change of the id, closing on null, and does not echo it back', () => {
      const onChange = vi.fn();
      const {detail, update} = setup({controlledId: null, onChange});
      update({controlledId: 'a'});
      expect(detail().current).toMatchObject({id: 'a'});
      update({controlledId: 'b'});
      expect(detail().current).toMatchObject({id: 'b'});
      update({controlledId: null});
      expect(detail().current).toBeNull();
      expect(onChange).not.toHaveBeenCalled();
    });

    it('reports its own opens, steps and closes once each', () => {
      const onChange = vi.fn();
      const {detail, open, update} = setup({controlledId: null, onChange});
      open('a');
      expect(onChange).toHaveBeenLastCalledWith('a', {id: 'a', name: 'a'});
      update({controlledId: 'a'});
      act(() => detail().step('next'));
      expect(onChange).toHaveBeenLastCalledWith('b', {id: 'b', name: 'b'});
      // The app has not written it back yet: a render meanwhile does not report it again.
      update({rows: page(['a', 'b'], ' (fresh)')});
      act(() => detail().close());
      expect(onChange).toHaveBeenLastCalledWith(null, null);
      expect(onChange).toHaveBeenCalledTimes(3);
    });

    it('reports a step across a server page once the row arrives', () => {
      const onChange = vi.fn();
      const {detail, update} = setup({controlledId: 'b', onChange});
      act(() => detail().step('next'));
      update({pageIndex: 1, loading: true});
      expect(onChange).not.toHaveBeenCalled();
      update({loading: false, rows: page(['c', 'd'])});
      expect(onChange).toHaveBeenCalledWith('c', {id: 'c', name: 'c'});
      update({controlledId: 'c'});
      expect(detail().current).toMatchObject({id: 'c', index: 3});
    });

    it('reports the close a filter change makes', () => {
      const onChange = vi.fn();
      const {detail, update} = setup({controlledId: 'a', onChange});
      update({queryKey: 'q=acme'});
      expect(detail().current).toBeNull();
      expect(onChange).toHaveBeenCalledWith(null, null);
    });

    it('reports changes without controlling when only onChange is given', () => {
      const onChange = vi.fn();
      const {detail, open} = setup({onChange});
      open('b');
      act(() => detail().close());
      expect(onChange.mock.calls).toEqual([
        ['b', {id: 'b', name: 'b'}],
        [null, null],
      ]);
    });
  });
});
