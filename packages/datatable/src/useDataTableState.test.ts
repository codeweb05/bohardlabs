/**
 * Direct coverage for `useDataTableState`, the state core the DataTable is built on.
 *
 * The component tests exercise most of it through the rendered table, but three paths
 * are hard to reach from there and were uncovered: the mount-time sync of a persisted
 * column layout to the parent callbacks, the data-identity version counter, and the
 * column-sizing handler. Each is called out in its own block below.
 */
import {act, renderHook} from '@testing-library/react';
import {useEffect} from 'react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

import {getTableStateStorageKey} from './storage/storageKey';
import type {PersistedTableState} from './types';
import type {UseDataTableStateOptions} from './useDataTableState';
import {useDataTableState} from './useDataTableState';

const TABLE_ID = 'state-core-table';

function baseOptions(overrides: Partial<UseDataTableStateOptions> = {}): UseDataTableStateOptions {
  return {
    initialPageSize: 25,
    initialSorting: [],
    initialFilters: [],
    initialGlobalFilter: '',
    initialColumnOrder: [],
    initialColumnPinning: {start: [], end: []},
    initialColumnVisibility: {},
    columnIds: ['name', 'email'],
    initialRowSelection: {},
    manualPagination: false,
    initialDensity: 'comfortable',
    initialGrouping: [],
    data: [],
    ...overrides,
  };
}

function persist(state: PersistedTableState) {
  localStorage.setItem(getTableStateStorageKey(TABLE_ID), JSON.stringify(state));
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  localStorage.clear();
});

// ===========================================================================
// useDataTableState.ts:22-31 — `syncPersistedColumnLayout`, run once from a mount effect.
//
// A user reorders or hides columns, the layout is written to localStorage, and on the
// next visit the table restores it. The parent still holds its own copy of that layout
// (the column-ordering and column-visibility toolbars are driven from it), so it has to
// be told, or the toolbar and the table disagree from the first paint.
//
// The `length > 0` and `Object.keys(...).length > 0` guards are the interesting part:
// an empty persisted layout must NOT fire the callback, because "no saved order" and
// "an order with nothing in it" would otherwise both wipe the parent's state.
// ===========================================================================
describe('useDataTableState — restoring a persisted column layout', () => {
  it('reports a persisted column order to the parent on mount', () => {
    persist({columnOrder: ['email', 'name']});
    const onColumnOrderChange = vi.fn();

    renderHook(() => useDataTableState(baseOptions({tableId: TABLE_ID, onColumnOrderChange})));

    expect(onColumnOrderChange).toHaveBeenCalledWith(['email', 'name']);
  });

  it('reports a persisted column visibility to the parent on mount', () => {
    persist({columnVisibility: {email: false}});
    const onColumnVisibilityChange = vi.fn();

    renderHook(() => useDataTableState(baseOptions({tableId: TABLE_ID, onColumnVisibilityChange})));

    expect(onColumnVisibilityChange).toHaveBeenCalledWith({email: false});
  });

  it('reports both when both were persisted', () => {
    persist({columnOrder: ['email', 'name'], columnVisibility: {email: false}});
    const onColumnOrderChange = vi.fn();
    const onColumnVisibilityChange = vi.fn();

    renderHook(() =>
      useDataTableState(baseOptions({tableId: TABLE_ID, onColumnOrderChange, onColumnVisibilityChange})),
    );

    expect(onColumnOrderChange).toHaveBeenCalledWith(['email', 'name']);
    expect(onColumnVisibilityChange).toHaveBeenCalledWith({email: false});
  });

  it('stays quiet when the persisted layout is empty', () => {
    // An empty array and an empty object mean "nothing was saved". Passing them on
    // would clear a column order the parent had set from its own defaults.
    persist({columnOrder: [], columnVisibility: {}});
    const onColumnOrderChange = vi.fn();
    const onColumnVisibilityChange = vi.fn();

    renderHook(() =>
      useDataTableState(baseOptions({tableId: TABLE_ID, onColumnOrderChange, onColumnVisibilityChange})),
    );

    expect(onColumnOrderChange).not.toHaveBeenCalled();
    expect(onColumnVisibilityChange).not.toHaveBeenCalled();
  });

  it('stays quiet when nothing was persisted at all', () => {
    const onColumnOrderChange = vi.fn();

    renderHook(() => useDataTableState(baseOptions({tableId: TABLE_ID, onColumnOrderChange})));

    expect(onColumnOrderChange).not.toHaveBeenCalled();
  });

  it('syncs once, not on every render', () => {
    // The effect is guarded by a ref rather than a dependency list. Re-firing it would
    // overwrite a layout the user changed after mount with the stale persisted one.
    persist({columnOrder: ['email', 'name']});
    const onColumnOrderChange = vi.fn();
    const {rerender} = renderHook(() => useDataTableState(baseOptions({tableId: TABLE_ID, onColumnOrderChange})));

    rerender();
    rerender();

    expect(onColumnOrderChange).toHaveBeenCalledTimes(1);
  });

  it('does not touch storage without a tableId', () => {
    // Persistence is opt-in: no tableId means no read, so no sync either.
    persist({columnOrder: ['email', 'name']});
    const onColumnOrderChange = vi.fn();

    const {result} = renderHook(() => useDataTableState(baseOptions({onColumnOrderChange})));

    expect(result.current.isPersistenceEnabled).toBe(false);
    expect(onColumnOrderChange).not.toHaveBeenCalled();
  });
});

// ===========================================================================
// useDataTableState.ts:122-128 — the data version counter.
//
// TableBody memoizes its rows, and TanStack hands back the same row objects when only
// the underlying array identity changed. The counter is what tells the body that the
// data it is holding is stale: it increments during render whenever `data` is a
// different reference, and stays put when it is not.
//
// Getting this wrong is invisible in a test that mounts once, and shows up in the app
// as a table that keeps painting the previous page's rows after a refetch.
// ===========================================================================
describe('useDataTableState — the data version counter', () => {
  it('starts at zero', () => {
    const {result} = renderHook(() => useDataTableState(baseOptions({data: []})));

    expect(result.current.dataVersion).toBe(0);
  });

  it('increments when the data array is a new reference', () => {
    const {result, rerender} = renderHook((props: UseDataTableStateOptions) => useDataTableState(props), {
      initialProps: baseOptions({data: [{id: 1}]}),
    });

    rerender(baseOptions({data: [{id: 1}]}));

    expect(result.current.dataVersion).toBe(1);
  });

  it('holds steady when the same array is passed again', () => {
    // A parent that memoizes its rows re-renders for unrelated reasons all the time.
    // Bumping the version there would throw away the body's memo on every keystroke.
    const data = [{id: 1}];
    const {result, rerender} = renderHook((props: UseDataTableStateOptions) => useDataTableState(props), {
      initialProps: baseOptions({data}),
    });

    rerender(baseOptions({data}));
    rerender(baseOptions({data}));

    expect(result.current.dataVersion).toBe(0);
  });
});

// ===========================================================================
// useDataTableState.ts:273-278 — `handleColumnSizingChange`.
//
// This is wired to TanStack's `onColumnSizingChange`, which calls it with an updater
// function while a resize handle is being dragged and with a plain object when sizing
// is set outright. Both shapes have to work: treating the function as a value stores a
// function where a width map belongs, and the columns render at `NaN` pixels.
// ===========================================================================
describe('useDataTableState — column sizing', () => {
  it('applies a plain sizing object', () => {
    const {result} = renderHook(() => useDataTableState(baseOptions()));

    act(() => {
      result.current.handleColumnSizingChange({name: 240});
    });

    expect(result.current.columnSizing).toEqual({name: 240});
  });

  it('applies an updater against the previous sizing', () => {
    const {result} = renderHook(() => useDataTableState(baseOptions()));

    act(() => {
      result.current.handleColumnSizingChange({name: 240});
    });
    act(() => {
      result.current.handleColumnSizingChange((prev) => ({...prev, email: 120}));
    });

    expect(result.current.columnSizing).toEqual({name: 240, email: 120});
  });
});

// ===========================================================================
// The change handlers accept both shapes TanStack hands out: an updater function while
// the table drives the change, and a plain value when something sets the state outright
// (`table.setPageIndex`, `table.setSorting([...])`, a consumer holding the instance).
// The component tests only ever produce one shape per handler, so the other one, and
// the parent notification that hangs off it, is pinned here.
// ===========================================================================
describe('useDataTableState, updater shapes', () => {
  it('applies a plain pagination object', () => {
    const {result} = renderHook(() => useDataTableState(baseOptions()));

    act(() => {
      result.current.handlePaginationChange({pageIndex: 3, pageSize: 50});
    });

    expect(result.current.pagination).toEqual({pageIndex: 3, pageSize: 50});
  });

  it('keeps the pagination object when the same page is set again', () => {
    // A new object with the old numbers would read as a change and be reported twice.
    const {result} = renderHook(() => useDataTableState(baseOptions()));
    const before = result.current.pagination;

    act(() => {
      result.current.handlePaginationChange((prev) => ({...prev}));
    });

    expect(result.current.pagination).toBe(before);
  });

  it('applies a plain sorting array', () => {
    const {result} = renderHook(() => useDataTableState(baseOptions()));

    act(() => {
      result.current.handleSortingChange([{id: 'name', desc: true}]);
    });

    expect(result.current.sorting).toEqual([{id: 'name', desc: true}]);
  });

  it('applies a filter updater against the current filters and returns to the first page', () => {
    // A filter narrows the result set, so the page the user was on may no longer exist.
    const {result} = renderHook(() =>
      useDataTableState(baseOptions({initialFilters: [{id: 'status', value: 'active'}]})),
    );
    act(() => {
      result.current.handlePaginationChange({pageIndex: 4, pageSize: 25});
    });

    act(() => {
      result.current.handleFiltersChange((prev) => [...prev, {id: 'name', value: 'soap'}]);
    });

    expect(result.current.columnFilters).toEqual([
      {id: 'status', value: 'active'},
      {id: 'name', value: 'soap'},
    ]);
    expect(result.current.pagination.pageIndex).toBe(0);
  });

  it('applies a column order updater and reports the result to the parent', () => {
    const onColumnOrderChange = vi.fn();
    const {result} = renderHook(() =>
      useDataTableState(baseOptions({initialColumnOrder: ['name', 'email'], onColumnOrderChange})),
    );

    act(() => {
      result.current.handleColumnOrderChange((prev) => prev.toReversed());
    });

    expect(result.current.columnOrder).toEqual(['email', 'name']);
    expect(onColumnOrderChange).toHaveBeenCalledWith(['email', 'name']);
  });

  it('applies a plain row selection and reports it to the parent', () => {
    const onRowSelectionChange = vi.fn();
    const {result} = renderHook(() => useDataTableState(baseOptions({onRowSelectionChange})));

    act(() => {
      result.current.handleRowSelectionChange({'row-2': true});
    });

    expect(result.current.rowSelection).toEqual({'row-2': true});
    expect(onRowSelectionChange).toHaveBeenCalledWith({'row-2': true});
  });
});

// ===========================================================================
// React StrictMode runs every mount effect twice in development. The mount sync is
// guarded by a ref for exactly that case: without the guard a consumer's
// `onColumnOrderChange` fires twice on every page load in dev, which reads as a bug in
// their own state handling.
// ===========================================================================
describe('useDataTableState, under StrictMode', () => {
  it('reports the persisted layout once even though the mount effect runs twice', () => {
    persist({columnOrder: ['email', 'name']});
    const onColumnOrderChange = vi.fn();

    renderHook(() => useDataTableState(baseOptions({tableId: TABLE_ID, onColumnOrderChange})), {
      reactStrictMode: true,
    });

    expect(onColumnOrderChange).toHaveBeenCalledTimes(1);
  });
});

// ===========================================================================
// `applySnapshot`: a whole state handed to a mounted table, by back/forward (#3) or a
// saved-view switch (#2). It is not a user edit, so none of the side effects a user edit
// carries apply: the page is not reset, and the change is tagged with where it came from
// so the URL writer does not echo it back into history.
// ===========================================================================
describe('useDataTableState, applying a snapshot', () => {
  it('applies every slice in a snapshot in one commit', () => {
    // Counted in an effect, not in the render: a page change adjusts state during render,
    // which runs the render twice for one commit.
    let commits = 0;
    const {result} = renderHook(() => {
      useEffect(() => {
        commits += 1;
      });
      return useDataTableState(baseOptions());
    });
    const before = commits;

    act(() => {
      result.current.applySnapshot(
        {
          pagination: {pageIndex: 2, pageSize: 10},
          sorting: [{id: 'name', desc: false}],
          columnFilters: [{id: 'email', value: 'a'}],
          globalFilter: 'acme',
          columnOrder: ['email', 'name'],
          columnVisibility: {email: false},
          columnSizing: {name: 200},
          columnPinning: {start: ['name'], end: []},
        },
        {source: 'url'},
      );
    });

    expect(commits - before).toBe(1);
    expect(result.current.pagination).toEqual({pageIndex: 2, pageSize: 10});
    expect(result.current.sorting).toEqual([{id: 'name', desc: false}]);
    expect(result.current.columnFilters).toEqual([{id: 'email', value: 'a'}]);
    expect(result.current.globalFilter).toBe('acme');
    expect(result.current.columnOrder).toEqual(['email', 'name']);
    expect(result.current.columnVisibility).toEqual({email: false});
    expect(result.current.columnSizing).toEqual({name: 200});
    expect(result.current.columnPinning).toEqual({start: ['name'], end: []});
  });

  it('reports a layout in the snapshot to the column callbacks', () => {
    const onColumnOrderChange = vi.fn();
    const onColumnVisibilityChange = vi.fn();
    const {result} = renderHook(() => useDataTableState(baseOptions({onColumnOrderChange, onColumnVisibilityChange})));

    act(() => {
      result.current.applySnapshot(
        {columnOrder: ['email', 'name'], columnVisibility: {email: false}},
        {source: 'view'},
      );
    });

    expect(onColumnOrderChange).toHaveBeenCalledWith(['email', 'name']);
    expect(onColumnVisibilityChange).toHaveBeenCalledWith({email: false});
  });

  it("keeps the snapshot's page index instead of resetting it", () => {
    const {result} = renderHook(() => useDataTableState(baseOptions()));

    act(() => {
      result.current.applySnapshot(
        {columnFilters: [{id: 'name', value: 'soap'}], pagination: {pageIndex: 3, pageSize: 25}},
        {source: 'url'},
      );
    });

    expect(result.current.pagination.pageIndex).toBe(3);
  });

  it('emits onServerStateChange once per snapshot', () => {
    const onServerStateChange = vi.fn();
    const {result} = renderHook(() => useDataTableState(baseOptions({onServerStateChange})));
    onServerStateChange.mockClear();

    act(() => {
      result.current.applySnapshot(
        {
          columnFilters: [{id: 'name', value: 'soap'}],
          globalFilter: 'x',
          sorting: [{id: 'name', desc: true}],
          pagination: {pageIndex: 1, pageSize: 25},
        },
        {source: 'url'},
      );
    });

    expect(onServerStateChange).toHaveBeenCalledTimes(1);
    expect(onServerStateChange).toHaveBeenCalledWith({
      pagination: {pageIndex: 1, pageSize: 25},
      sorting: [{id: 'name', desc: true}],
      columnFilters: [{id: 'name', value: 'soap'}],
      globalFilter: 'x',
    });
  });

  it('leaves slices the snapshot omits unchanged', () => {
    const {result} = renderHook(() =>
      useDataTableState(baseOptions({initialSorting: [{id: 'email', desc: false}], initialGlobalFilter: 'keep'})),
    );
    act(() => {
      result.current.handlePaginationChange({pageIndex: 4, pageSize: 25});
    });

    act(() => {
      result.current.applySnapshot({columnFilters: [{id: 'name', value: 'soap'}]}, {source: 'url'});
    });

    expect(result.current.sorting).toEqual([{id: 'email', desc: false}]);
    expect(result.current.globalFilter).toBe('keep');
    expect(result.current.pagination).toEqual({pageIndex: 4, pageSize: 25});
  });

  it('clears selection only when the page changed in server mode', () => {
    const onRowSelectionChange = vi.fn();
    const {result} = renderHook(() => useDataTableState(baseOptions({manualPagination: true, onRowSelectionChange})));
    act(() => {
      result.current.handleRowSelectionChange({'row-1': true});
    });

    act(() => {
      result.current.applySnapshot({sorting: [{id: 'name', desc: true}]}, {source: 'url'});
    });
    expect(result.current.rowSelection).toEqual({'row-1': true});

    act(() => {
      result.current.applySnapshot({pagination: {pageIndex: 1, pageSize: 25}}, {source: 'url'});
    });
    expect(result.current.rowSelection).toEqual({});
  });

  it('marks the change with its source so a writer can skip it', () => {
    const {result} = renderHook(() => useDataTableState(baseOptions()));
    expect(result.current.lastChangeSource.current).toBe('user');

    act(() => {
      result.current.applySnapshot({globalFilter: 'a'}, {source: 'url'});
    });
    expect(result.current.lastChangeSource.current).toBe('url');

    act(() => {
      result.current.applySnapshot({globalFilter: 'b'}, {source: 'view'});
    });
    expect(result.current.lastChangeSource.current).toBe('view');
  });

  it('a later user change is marked as user-driven again', () => {
    const {result} = renderHook(() => useDataTableState(baseOptions()));
    const userChanges: ((state: typeof result.current) => void)[] = [
      (state) => state.handlePaginationChange({pageIndex: 1, pageSize: 25}),
      (state) => state.handleSortingChange([{id: 'name', desc: false}]),
      (state) => state.handleFiltersChange([{id: 'name', value: 'x'}]),
      (state) => state.handleGlobalFilterChange('y'),
      (state) => state.handleResetToDefault(),
    ];

    for (const change of userChanges) {
      act(() => {
        result.current.applySnapshot({globalFilter: 'from-url'}, {source: 'url'});
      });
      act(() => {
        change(result.current);
      });
      expect(result.current.lastChangeSource.current).toBe('user');
    }
  });
});
