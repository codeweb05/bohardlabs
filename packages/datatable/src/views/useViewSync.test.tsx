/**
 * The two directions between the live table and the tab in front: a change the user makes is
 * written to the tab, and a view brought to the front is applied without being written back.
 */
import type {RowSelectionState} from '@tanstack/react-table';
import {act, renderHook} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import type {DataTableColumnDef, RowData} from '../types';
import type {ChangeSource, TableSnapshot} from '../useDataTableState';
import type {SavedViews} from './useSavedViews';
import {useViewSync} from './useViewSync';
import type {ViewOptions} from './viewState';

const columns: readonly DataTableColumnDef<RowData>[] = [{id: 'name', header: 'Name', filterConfig: {type: 'text'}}];

const OPTIONS: ViewOptions<RowData> = {
  columns,
  defaults: {
    sorting: [],
    pageSize: 25,
    layout: {columnOrder: [], columnPinning: {start: [], end: []}, columnVisibility: {}},
  },
};

const BLANK = {
  internalPagination: {pageIndex: 0, pageSize: 25},
  sorting: [],
  columnFilters: [],
  globalFilter: '',
  columnOrder: [],
  columnPinning: {start: [], end: []},
  columnVisibility: {},
  columnSizing: {},
};

function views(): SavedViews {
  return {
    record: {version: 1, tabs: [], activeId: 'a'},
    views: [],
    initial: {
      pagination: {pageIndex: 0, pageSize: 25},
      sorting: [],
      columnFilters: [],
      globalFilter: '',
      columnOrder: [],
      columnPinning: {start: [], end: []},
      columnVisibility: {},
      columnSizing: {},
    },
    status: null,
    dispatch: vi.fn(),
    follow: vi.fn(),
    retry: vi.fn(),
    setDefault: vi.fn(),
    remove: vi.fn(async () => undefined),
  };
}

function render(saved: SavedViews | null, rowSelection: RowSelectionState = {}) {
  const lastChangeSource: {current: ChangeSource} = {current: 'user'};
  const table = {
    ...BLANK,
    rowSelection,
    lastChangeSource,
    applySnapshot: vi.fn(),
    handleRowSelectionChange: vi.fn(),
  };
  const applyRef: {current: ((snapshot: Required<TableSnapshot>) => void) | null} = {current: null};
  const utils = renderHook((live: typeof table) => useViewSync(saved, live, OPTIONS, applyRef), {
    initialProps: table,
  });
  return {...utils, table, applyRef};
}

describe('useViewSync', () => {
  it('writes nothing for the state the table mounted with, or for a render that changed nothing', () => {
    const saved = views();
    const {rerender, table} = render(saved);
    rerender(table);
    rerender({...table});
    expect(saved.dispatch).not.toHaveBeenCalled();
  });

  it('writes a change the user makes to the tab in front', () => {
    const saved = views();
    const {rerender, table} = render(saved);
    rerender({...table, globalFilter: 'acme'});
    expect(saved.dispatch).toHaveBeenCalledWith({
      type: 'update',
      id: 'a',
      state: expect.objectContaining({globalFilter: 'acme'}),
    });
  });

  it('hands back, forward or a link to the views to follow, at the page it landed on', () => {
    const saved = views();
    const {rerender, table} = render(saved);
    table.lastChangeSource.current = 'url';
    rerender({...table, internalPagination: {pageIndex: 2, pageSize: 25}, globalFilter: 'acme'});
    expect(saved.follow).toHaveBeenCalledWith(expect.objectContaining({globalFilter: 'acme'}), 2);
    expect(saved.dispatch).not.toHaveBeenCalled();
  });

  it('writes nothing while views are off', () => {
    const {rerender, table, applyRef} = render(null);
    rerender({...table, globalFilter: 'acme'});
    // The ref is still pointed at the table, which is harmless with no views to switch to.
    expect(applyRef.current).toBeTypeOf('function');
  });

  it('applies a view as a view change, clears the selection, and does not write it back', () => {
    const saved = views();
    const {rerender, table, applyRef} = render(saved, {'row-1': true});
    const snapshot: Required<TableSnapshot> = {...saved.initial, globalFilter: 'acme'};

    act(() => applyRef.current?.(snapshot));
    rerender({...table, globalFilter: 'acme'});

    expect(table.applySnapshot).toHaveBeenCalledWith(snapshot, {source: 'view'});
    expect(table.handleRowSelectionChange).toHaveBeenCalledWith({});
    expect(saved.dispatch).not.toHaveBeenCalled();
  });

  it('leaves an empty selection alone when it applies a view', () => {
    const {table, applyRef} = render(views());
    act(() => applyRef.current?.(views().initial));
    expect(table.handleRowSelectionChange).not.toHaveBeenCalled();
  });
});
