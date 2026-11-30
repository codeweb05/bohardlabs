import type {SortingState} from '@tanstack/react-table';
/**
 * The URL layer against the real state hook: what a table starts from when a URL, a stored
 * entry and the defaults disagree, and what it writes back.
 */
import {act, renderHook} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

import {getTableStateStorageKey} from '../storage/storageKey';
import type {DataTableColumnDef, DataTableUrlState, PersistedTableState, RowData, ServerTableState} from '../types';
import {useDataTableState} from '../useDataTableState';
import {useInitialUrl, useUrlState} from './useUrlState';

const TABLE_ID = 'url-state-table';

const columns: readonly DataTableColumnDef<RowData>[] = [
  {
    id: 'status',
    header: 'Status',
    filterConfig: {
      type: 'select',
      options: [
        {label: 'Pending', value: 'pending'},
        {label: 'Failed', value: 'failed'},
      ],
    },
  },
  {id: 'name', header: 'Name', filterConfig: {type: 'text'}},
  // Named like a reserved key, so its filter never reaches the URL.
  {id: 'q', header: 'Query', filterConfig: {type: 'text'}},
  {id: 'created', header: 'Created'},
];

/** An address bar in memory. `write` records every call; `navigate` is back, forward or a link. */
function memoryUrl(search = '') {
  let params = new URLSearchParams(search);
  const listeners = new Set<() => void>();
  const write = vi.fn((next: URLSearchParams, _options: {readonly replace: boolean}) => {
    params = new URLSearchParams(next);
  });
  const adapter: DataTableUrlState = {
    read: () => new URLSearchParams(params),
    write,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  return {
    adapter,
    write,
    listeners,
    search: () => params.toString(),
    navigate(next: string) {
      params = new URLSearchParams(next);
      for (const listener of listeners) listener();
    },
  };
}

interface HarnessProps {
  readonly urlState?: DataTableUrlState;
  readonly initialSorting?: SortingState;
  readonly columns?: readonly DataTableColumnDef<RowData>[];
  readonly onServerStateChange?: (state: ServerTableState) => void;
}

function useHarness({
  urlState,
  initialSorting = [],
  columns: tableColumns = columns,
  onServerStateChange,
}: HarnessProps) {
  const options = {columns: tableColumns, defaults: {sorting: initialSorting, pageSize: 25}};
  const initialUrl = useInitialUrl(urlState, options);
  const state = useDataTableState({
    tableId: TABLE_ID,
    initialPageSize: 25,
    initialSorting,
    initialFilters: [],
    initialGlobalFilter: '',
    initialColumnOrder: [],
    initialColumnPinning: {start: [], end: []},
    initialColumnVisibility: {},
    columnIds: tableColumns.map(({id}) => id),
    initialRowSelection: {},
    manualPagination: true,
    initialDensity: 'comfortable',
    initialGrouping: [],
    data: [],
    onServerStateChange,
    initialUrl,
  });
  useUrlState({urlState, options, initialUrl, table: state});
  return state;
}

function serverState(state: ReturnType<typeof useHarness>): ServerTableState {
  const {pagination, sorting, columnFilters, globalFilter} = state;
  return {pagination, sorting, columnFilters, globalFilter};
}

function persist(state: PersistedTableState) {
  localStorage.setItem(getTableStateStorageKey(TABLE_ID), JSON.stringify(state));
}

const STORED: PersistedTableState = {
  version: 2,
  sorting: [{id: 'name', desc: false}],
  columnFilters: [
    {id: 'status', value: 'failed'},
    {id: 'q', value: 'local'},
  ],
  globalFilter: 'old',
  pageIndex: 3,
  pageSize: 10,
  density: 'compact',
  columnOrder: ['created', 'name', 'status', 'q'],
};

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  localStorage.clear();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('useUrlState, reading the URL on mount', () => {
  it('takes every slice from the URL when it holds any owned key', () => {
    persist(STORED);
    const url = memoryUrl('status=pending&sort=-created&page=2&size=100&q=acme');
    const {result} = renderHook(() => useHarness({urlState: url.adapter}));
    expect(serverState(result.current)).toEqual({
      pagination: {pageIndex: 1, pageSize: 100},
      sorting: [{id: 'created', desc: true}],
      // The `q` column has no URL key, so its stored filter stays.
      columnFilters: [
        {id: 'status', value: 'pending'},
        {id: 'q', value: 'local'},
      ],
      globalFilter: 'acme',
    });
  });

  it('treats a missing key as default when the URL holds another owned key', () => {
    persist(STORED);
    const url = memoryUrl('status=pending');
    const {result} = renderHook(() =>
      useHarness({urlState: url.adapter, initialSorting: [{id: 'created', desc: true}]}),
    );
    expect(serverState(result.current)).toEqual({
      pagination: {pageIndex: 0, pageSize: 25},
      sorting: [{id: 'created', desc: true}],
      columnFilters: [
        {id: 'status', value: 'pending'},
        {id: 'q', value: 'local'},
      ],
      globalFilter: '',
    });
  });

  it('falls through to the stored entry when the URL holds no owned key', () => {
    persist(STORED);
    const url = memoryUrl('tab=billing');
    const {result} = renderHook(() => useHarness({urlState: url.adapter}));
    expect(serverState(result.current)).toEqual({
      pagination: {pageIndex: 3, pageSize: 10},
      sorting: [{id: 'name', desc: false}],
      columnFilters: STORED.columnFilters,
      globalFilter: 'old',
    });
  });

  it('fills a kept-locally key from the stored entry', () => {
    persist({...STORED, columnFilters: [{id: 'name', value: 'a very long name'}]});
    const url = memoryUrl('name=~&q=~&status=pending');
    const {result} = renderHook(() => useHarness({urlState: url.adapter}));
    expect(result.current.columnFilters).toEqual([
      {id: 'status', value: 'pending'},
      {id: 'name', value: 'a very long name'},
    ]);
    expect(result.current.globalFilter).toBe('old');
  });

  it('drops a kept-locally key the stored entry does not have', () => {
    const url = memoryUrl('name=~&q=~');
    const {result} = renderHook(() => useHarness({urlState: url.adapter}));
    expect(result.current.columnFilters).toEqual([]);
    expect(result.current.globalFilter).toBe('');
  });

  it('never takes column layout, density or wrap from the URL', () => {
    persist(STORED);
    const url = memoryUrl('status=pending&density=comfortable&columnOrder=status&wrapCells=true');
    const {result} = renderHook(() => useHarness({urlState: url.adapter}));
    expect(result.current.density).toBe('compact');
    expect(result.current.columnOrder).toEqual(STORED.columnOrder);
    expect(result.current.wrapCells).toBe(false);
  });

  it('normalises the URL on mount with replace', () => {
    const url = memoryUrl('tab=billing&page=abc&size=25&status=pending&q=');
    renderHook(() => useHarness({urlState: url.adapter}));
    expect(url.write).toHaveBeenCalledTimes(1);
    expect(url.write.mock.calls[0]?.[1]).toEqual({replace: true});
    expect(url.search()).toBe('tab=billing&status=pending');
  });

  it('does not write on mount when the URL already says what the table shows', () => {
    const url = memoryUrl('tab=billing&status=pending&page=2');
    renderHook(() => useHarness({urlState: url.adapter}));
    expect(url.write).not.toHaveBeenCalled();
  });

  it('writes the stored state into a URL that holds none of its keys', () => {
    persist(STORED);
    const url = memoryUrl('tab=billing');
    renderHook(() => useHarness({urlState: url.adapter}));
    expect(url.write).toHaveBeenCalledWith(expect.any(URLSearchParams), {replace: true});
    expect(url.search()).toBe('tab=billing&q=old&sort=name&status=failed&page=4&size=10');
  });

  it('emits the URL state once on mount', () => {
    const onServerStateChange = vi.fn();
    const url = memoryUrl('status=failed');
    renderHook(() => useHarness({urlState: url.adapter, onServerStateChange}));
    expect(onServerStateChange).toHaveBeenCalledTimes(1);
    expect(onServerStateChange).toHaveBeenCalledWith({
      pagination: {pageIndex: 0, pageSize: 25},
      sorting: [],
      columnFilters: [{id: 'status', value: 'failed'}],
      globalFilter: '',
    });
  });

  it('warns once per key and reason in development and never in production', () => {
    vi.stubEnv('NODE_ENV', 'development');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    renderHook(() => useHarness({urlState: memoryUrl('status=nope,nope&page=0').adapter}));
    expect(warn.mock.calls).toEqual([
      [
        '[DataTable] The column "q" has the id of a URL key the table reserves (q, sort, page, size), so its filter stays out of the URL.',
      ],
      ['[DataTable] Ignored the URL param "status": no option "nope".'],
      ['[DataTable] Ignored the URL param "page": not a whole number of at least 1.'],
    ]);

    warn.mockClear();
    vi.stubEnv('NODE_ENV', 'production');
    renderHook(() => useHarness({urlState: memoryUrl('status=nope&page=0').adapter}));
    expect(warn).not.toHaveBeenCalled();
  });

  it('reads nothing and writes nothing without an adapter', () => {
    persist(STORED);
    const {result} = renderHook(() => useHarness({}));
    expect(result.current.globalFilter).toBe('old');
    expect(result.current.pagination).toEqual({pageIndex: 3, pageSize: 10});
  });
});

/** Mounts the harness on `search` and clears the mount's normalising write. */
function mounted(search = '', props: Omit<HarnessProps, 'urlState'> = {}) {
  const url = memoryUrl(search);
  const view = renderHook((current: HarnessProps) => useHarness(current), {
    initialProps: {...props, urlState: url.adapter},
  });
  url.write.mockClear();
  return {url, ...view};
}

function lastWrite(url: ReturnType<typeof memoryUrl>) {
  return url.write.mock.lastCall?.[1];
}

/** The adapter `useBrowserUrlState` hands out before hydration: reads empty, writes nowhere. */
const inert: DataTableUrlState = {read: () => new URLSearchParams(), write: () => undefined};

describe('useUrlState, writing the URL', () => {
  it('pushes on a page change', () => {
    const {url, result} = mounted();
    act(() => result.current.handlePaginationChange({pageIndex: 2, pageSize: 25}));
    expect(url.search()).toBe('page=3');
    expect(lastWrite(url)).toEqual({replace: false});
  });

  it('pushes on a page size change', () => {
    const {url, result} = mounted();
    act(() => result.current.handlePaginationChange({pageIndex: 0, pageSize: 100}));
    expect(url.search()).toBe('size=100');
    expect(lastWrite(url)).toEqual({replace: false});
  });

  it('pushes on a filter change', () => {
    const {url, result} = mounted();
    act(() => result.current.handleFiltersChange([{id: 'status', value: 'failed'}]));
    expect(url.search()).toBe('status=failed');
    expect(lastWrite(url)).toEqual({replace: false});
  });

  it('encodes a filter on a column added after mount', () => {
    const {url, result, rerender} = mounted();
    const region: DataTableColumnDef<RowData> = {id: 'region', header: 'Region', filterConfig: {type: 'text'}};
    rerender({urlState: url.adapter, columns: [...columns, region]});

    act(() => result.current.handleFiltersChange([{id: 'region', value: 'north'}]));
    expect(url.search()).toBe('region=north');
  });

  it('pushes on a sort change', () => {
    const {url, result} = mounted();
    act(() => result.current.handleSortingChange([{id: 'created', desc: true}]));
    expect(url.search()).toBe('sort=-created');
    expect(lastWrite(url)).toEqual({replace: false});
  });

  it('pushes on clear all', () => {
    const {url, result} = mounted('q=acme&status=failed');
    act(() => {
      result.current.handleFiltersChange([]);
      result.current.handleGlobalFilterChange('');
    });
    expect(url.write).toHaveBeenCalledTimes(1);
    expect(url.search()).toBe('');
    expect(lastWrite(url)).toEqual({replace: false});
  });

  it('replaces on a search-only change', () => {
    const {url, result} = mounted('status=failed&page=3');
    act(() => result.current.handleGlobalFilterChange('acme'));
    expect(url.search()).toBe('q=acme&status=failed');
    expect(lastWrite(url)).toEqual({replace: true});
  });

  it('replaces on a search-only change after a back step to a URL in another key order', () => {
    const {url, result} = mounted('status=failed');
    act(() => url.navigate('size=10&status=failed&page=2'));
    act(() => result.current.handleGlobalFilterChange('acme'));
    expect(url.search()).toBe('q=acme&status=failed&size=10');
    expect(lastWrite(url)).toEqual({replace: true});
  });

  it('writes once, as a push, when a filter change also resets the page', () => {
    const {url, result} = mounted('page=3');
    act(() => result.current.handleFiltersChange([{id: 'status', value: 'pending'}]));
    expect(url.write).toHaveBeenCalledTimes(1);
    expect(url.search()).toBe('status=pending');
    expect(lastWrite(url)).toEqual({replace: false});
  });

  it('keeps params the table does not own', () => {
    const {url, result} = mounted('tab=billing&status=failed&ref=7');
    act(() => result.current.handlePaginationChange({pageIndex: 1, pageSize: 25}));
    expect(url.search()).toBe('tab=billing&ref=7&status=failed&page=2');
  });

  it('writes nothing for a change the URL does not hold', () => {
    const {url, result} = mounted();
    act(() => result.current.handleFiltersChange([{id: 'q', value: 'local'}]));
    expect(url.write).not.toHaveBeenCalled();
  });
});

describe('useUrlState, back and forward', () => {
  it('applies the URL when subscribe notifies and the search differs', () => {
    const {url, result} = mounted('status=failed');
    act(() => url.navigate('sort=-created&page=2&size=10'));
    expect(serverState(result.current)).toEqual({
      pagination: {pageIndex: 1, pageSize: 10},
      sorting: [{id: 'created', desc: true}],
      columnFilters: [],
      globalFilter: '',
    });
  });

  it('applies the defaults for a URL with none of its keys, keeping filters the URL does not hold', () => {
    const {url, result} = mounted('status=failed&q=acme');
    act(() => result.current.handleFiltersChange([...result.current.columnFilters, {id: 'q', value: 'local'}]));
    act(() => url.navigate('tab=billing'));
    expect(serverState(result.current)).toEqual({
      pagination: {pageIndex: 0, pageSize: 25},
      sorting: [],
      columnFilters: [{id: 'q', value: 'local'}],
      globalFilter: '',
    });
  });

  it('keeps a kept-locally value through a back step', () => {
    const {url, result} = mounted();
    const long = 'n'.repeat(201);
    act(() => result.current.handleFiltersChange([{id: 'name', value: long}]));
    act(() =>
      result.current.handleFiltersChange([
        {id: 'name', value: long},
        {id: 'status', value: 'failed'},
      ]),
    );
    expect(url.search()).toBe('status=failed&name=%7E');
    act(() => url.navigate('name=~'));
    expect(result.current.columnFilters).toEqual([{id: 'name', value: long}]);
  });

  it('unsubscribes on unmount and when the adapter changes', () => {
    const {url, rerender, unmount} = mounted();
    expect(url.listeners.size).toBe(1);
    const next = memoryUrl();
    rerender({urlState: next.adapter});
    expect(url.listeners.size).toBe(0);
    expect(next.listeners.size).toBe(1);
    unmount();
    expect(next.listeners.size).toBe(0);
  });

  it('applies the URL when the adapter object changes and the search differs', () => {
    const {url, result, rerender} = mounted('status=failed');
    const other = memoryUrl('status=pending&page=2');
    // An adapter built in a router's render: no subscribe, a new object per URL.
    rerender({
      urlState: {read: () => other.adapter.read(), write: (params, options) => other.adapter.write(params, options)},
    });
    expect(result.current.columnFilters).toEqual([{id: 'status', value: 'pending'}]);
    expect(result.current.pagination).toEqual({pageIndex: 1, pageSize: 25});
    expect(url.write).not.toHaveBeenCalled();
    expect(other.write).not.toHaveBeenCalled();
  });

  it('does nothing when the read returns what the table last wrote', () => {
    const onServerStateChange = vi.fn();
    const {url, result, rerender} = mounted('', {onServerStateChange});
    act(() => result.current.handleFiltersChange([{id: 'status', value: 'failed'}]));
    onServerStateChange.mockClear();
    // A listener that also fires for the table's own write.
    act(() => url.navigate(url.search()));
    // An adapter rebuilt in a render, over the same URL.
    rerender({urlState: {...url.adapter}, onServerStateChange});
    expect(onServerStateChange).not.toHaveBeenCalled();
    expect(url.write).toHaveBeenCalledTimes(1);
  });

  it('applies once when an adapter with subscribe also changes identity for the same URL', () => {
    const onServerStateChange = vi.fn();
    const {url, rerender} = mounted('status=failed', {onServerStateChange});
    onServerStateChange.mockClear();
    act(() => url.navigate('status=pending'));
    rerender({urlState: {...url.adapter}, onServerStateChange});
    expect(onServerStateChange).toHaveBeenCalledTimes(1);
  });

  it('does not write back a state that came from the URL', () => {
    const {url} = mounted('status=failed');
    act(() => url.navigate('page=abc&status=pending'));
    expect(url.write).not.toHaveBeenCalled();
    expect(url.search()).toBe('page=abc&status=pending');
  });

  it('does not apply a URL that reads as the state the table already has', () => {
    const onServerStateChange = vi.fn();
    const {url} = mounted('status=failed', {onServerStateChange});
    onServerStateChange.mockClear();
    act(() => url.navigate('status=failed&page=1'));
    expect(onServerStateChange).not.toHaveBeenCalled();
  });

  it('emits onServerStateChange once per back step', () => {
    const onServerStateChange = vi.fn();
    const {url, result} = mounted('', {onServerStateChange});
    act(() => result.current.handleFiltersChange([{id: 'status', value: 'failed'}]));
    act(() => result.current.handlePaginationChange({pageIndex: 1, pageSize: 25}));
    onServerStateChange.mockClear();
    act(() => url.navigate('status=failed'));
    act(() => url.navigate(''));
    const page = {pageIndex: 0, pageSize: 25};
    expect(onServerStateChange.mock.calls).toEqual([
      [{pagination: page, sorting: [], columnFilters: [{id: 'status', value: 'failed'}], globalFilter: ''}],
      [{pagination: page, sorting: [], columnFilters: [], globalFilter: ''}],
    ]);
  });

  it('treats each of two quick writes as an echo when the router commits them late', () => {
    const onServerStateChange = vi.fn();
    const router = memoryUrl();
    // A router adapter memoized on the committed search: it reads that until the next render.
    const committed = (search: string): DataTableUrlState => ({
      read: () => new URLSearchParams(search),
      write: (params, options) => router.adapter.write(params, options),
    });
    const {result, rerender} = renderHook((current: HarnessProps) => useHarness(current), {
      initialProps: {urlState: committed(''), onServerStateChange},
    });
    act(() => result.current.handleFiltersChange([{id: 'status', value: 'failed'}]));
    act(() => result.current.handlePaginationChange({pageIndex: 1, pageSize: 25}));
    expect(router.search()).toBe('status=failed&page=2');
    onServerStateChange.mockClear();

    rerender({urlState: committed('status=failed'), onServerStateChange});
    rerender({urlState: committed('status=failed&page=2'), onServerStateChange});
    expect(onServerStateChange).not.toHaveBeenCalled();
    expect(result.current.pagination).toEqual({pageIndex: 1, pageSize: 25});
    expect(router.write).toHaveBeenCalledTimes(2);
  });

  it('writes a change back to the committed URL while an earlier write is still on its way', () => {
    const router = memoryUrl();
    const committed = (search: string): DataTableUrlState => ({
      read: () => new URLSearchParams(search),
      write: (params, options) => router.adapter.write(params, options),
    });
    const {result, rerender} = renderHook((current: HarnessProps) => useHarness(current), {
      initialProps: {urlState: committed('')},
    });
    act(() => result.current.handleFiltersChange([{id: 'status', value: 'failed'}]));
    act(() => result.current.handleFiltersChange([]));
    expect(router.search()).toBe('');

    rerender({urlState: committed('status=failed')});
    rerender({urlState: committed('')});
    expect(result.current.columnFilters).toEqual([]);
  });

  it('remembers only the last ten writes the router has not committed', () => {
    const router = memoryUrl();
    const committed = (search: string): DataTableUrlState => ({
      read: () => new URLSearchParams(search),
      write: (params, options) => router.adapter.write(params, options),
    });
    const {result, rerender} = renderHook((current: HarnessProps) => useHarness(current), {
      initialProps: {urlState: committed('')},
    });
    for (let pageIndex = 1; pageIndex <= 11; pageIndex++) {
      act(() => result.current.handlePaginationChange({pageIndex, pageSize: 25}));
    }
    // The oldest write was dropped, so its arrival reads as a navigation.
    rerender({urlState: committed('page=2')});
    expect(result.current.pagination).toEqual({pageIndex: 1, pageSize: 25});
  });

  it('applies a back step to a URL the table wrote earlier and has already seen', () => {
    const {url, result} = mounted();
    act(() => result.current.handleFiltersChange([{id: 'status', value: 'failed'}]));
    act(() => result.current.handleFiltersChange([{id: 'status', value: 'pending'}]));
    act(() => url.navigate('status=failed'));
    expect(result.current.columnFilters).toEqual([{id: 'status', value: 'failed'}]);
  });

  it('writes its state when a new adapter shows a URL its last write never reached', () => {
    persist(STORED);
    const {result, rerender} = renderHook((current: HarnessProps) => useHarness(current), {
      initialProps: {urlState: inert},
    });
    const live = memoryUrl('tab=billing');
    rerender({urlState: live.adapter});
    expect(result.current.globalFilter).toBe('old');
    expect(live.write).toHaveBeenCalledTimes(1);
    expect(live.write).toHaveBeenCalledWith(expect.any(URLSearchParams), {replace: true});
    expect(live.search()).toBe('tab=billing&q=old&sort=name&status=failed&page=4&size=10');
  });

  it('applies the URL a new adapter shows after hydration', () => {
    persist(STORED);
    const {result, rerender} = renderHook((current: HarnessProps) => useHarness(current), {
      initialProps: {urlState: inert},
    });
    const live = memoryUrl('status=pending');
    rerender({urlState: live.adapter});
    expect(result.current.columnFilters).toEqual([
      {id: 'status', value: 'pending'},
      {id: 'q', value: 'local'},
    ]);
    expect(live.write).not.toHaveBeenCalled();
  });

  it('starts following when an adapter arrives after mount', () => {
    const {result, rerender} = renderHook((current: HarnessProps) => useHarness(current), {
      initialProps: {},
    });
    const url = memoryUrl('status=pending');
    rerender({urlState: url.adapter});
    expect(result.current.columnFilters).toEqual([{id: 'status', value: 'pending'}]);
    expect(url.listeners.size).toBe(1);
    expect(url.write).not.toHaveBeenCalled();
  });
});
