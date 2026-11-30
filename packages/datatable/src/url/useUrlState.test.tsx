import type {SortingState} from '@tanstack/react-table';
/**
 * The URL layer against the real state hook: what a table starts from when a URL, a stored
 * entry and the defaults disagree, and what it writes back.
 */
import {renderHook} from '@testing-library/react';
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
  readonly onServerStateChange?: (state: ServerTableState) => void;
}

function useHarness({urlState, initialSorting = [], onServerStateChange}: HarnessProps) {
  const options = {columns, defaults: {sorting: initialSorting, pageSize: 25}};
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
    columnIds: columns.map(({id}) => id),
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
