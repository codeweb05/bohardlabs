import {describe, expect, it} from 'vitest';

import type {DataTableColumnDef, RowData, SavedViewState} from '../types';
import {fromViewState, readViewState, toViewState, viewKey, type LiveViewState, type ViewOptions} from './viewState';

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
  {id: 'created', header: 'Created'},
];

const OPTIONS: ViewOptions<RowData> = {
  columns,
  defaults: {
    sorting: [],
    pageSize: 25,
    layout: {columnOrder: [], columnPinning: {start: [], end: []}, columnVisibility: {created: false}},
  },
};

const LIVE: LiveViewState = {
  pagination: {pageIndex: 3, pageSize: 50},
  sorting: [{id: 'created', desc: true}],
  columnFilters: [{id: 'status', value: ['failed']}],
  globalFilter: 'acme',
  columnOrder: [],
  columnPinning: {start: [], end: []},
  columnVisibility: {created: false, name: false},
  columnSizing: {},
};

describe('toViewState', () => {
  it('stores layout as preferences only', () => {
    expect(toViewState(LIVE, OPTIONS)).toEqual({
      version: 1,
      sorting: [{id: 'created', desc: true}],
      columnFilters: [{id: 'status', value: ['failed']}],
      globalFilter: 'acme',
      pageSize: 50,
      // `created` is hidden by default, so only `name` is a choice. Order, pinning and sizing match the defaults.
      columnVisibility: {name: false},
    });
  });

  it('keeps an order, a pinning and sizes the user chose', () => {
    const state = toViewState(
      {...LIVE, columnOrder: ['name', 'status'], columnPinning: {start: ['name'], end: []}, columnSizing: {name: 240}},
      OPTIONS,
    );
    expect(state.columnOrder).toEqual(['name', 'status']);
    expect(state.columnPinning).toEqual({start: ['name'], end: []});
    expect(state.columnSizing).toEqual({name: 240});
  });

  it('never stores the page number, density, wrap or grouping', () => {
    const live = {...LIVE, density: 'compact', wrapCells: true, grouping: ['status']};
    expect(Object.keys(toViewState(live, OPTIONS)).sort()).toEqual([
      'columnFilters',
      'columnVisibility',
      'globalFilter',
      'pageSize',
      'sorting',
      'version',
    ]);
  });

  it('is plain JSON', () => {
    const state = toViewState(LIVE, OPTIONS);
    expect(JSON.parse(JSON.stringify(state))).toEqual(state);
    expect(Object.values(state)).not.toContain(undefined);
  });
});

describe('fromViewState', () => {
  it('starts at page 1 and lays the view over the default layout', () => {
    expect(fromViewState(toViewState(LIVE, OPTIONS), OPTIONS)).toEqual({
      pagination: {pageIndex: 0, pageSize: 50},
      sorting: [{id: 'created', desc: true}],
      columnFilters: [{id: 'status', value: ['failed']}],
      globalFilter: 'acme',
      columnOrder: [],
      columnPinning: {start: [], end: []},
      columnVisibility: {created: false, name: false},
      columnSizing: {},
    });
  });

  it('drops columns that no longer exist from every slice on load', () => {
    const view: SavedViewState = {
      version: 1,
      sorting: [
        {id: 'gone', desc: false},
        {id: 'name', desc: true},
      ],
      columnFilters: [
        {id: 'gone', value: 'x'},
        {id: 'status', value: ['pending']},
      ],
      globalFilter: '',
      pageSize: 25,
      columnOrder: ['gone', 'name'],
      columnVisibility: {gone: false, name: false},
      columnSizing: {gone: 100, name: 200},
      columnPinning: {start: ['gone'], end: ['name']},
    };
    expect(fromViewState(view, OPTIONS)).toEqual({
      pagination: {pageIndex: 0, pageSize: 25},
      sorting: [{id: 'name', desc: true}],
      columnFilters: [{id: 'status', value: ['pending']}],
      globalFilter: '',
      columnOrder: ['name'],
      columnPinning: {start: [], end: ['name']},
      columnVisibility: {created: false, name: false},
      columnSizing: {name: 200},
    });
  });
});

describe('readViewState', () => {
  const valid = toViewState(LIVE, OPTIONS);

  it('reads a state it wrote', () => {
    expect(readViewState(JSON.parse(JSON.stringify(valid)))).toEqual(valid);
  });

  it('reads the column sizes a view keeps', () => {
    expect(readViewState({...valid, columnSizing: {name: 240}})).toEqual({...valid, columnSizing: {name: 240}});
  });

  it('rejects a non-object or wrong-version state without throwing', () => {
    for (const value of [null, undefined, 'state', 3, [], {...valid, version: 2}, {...valid, version: undefined}]) {
      expect(readViewState(value)).toBeNull();
    }
  });

  it('rejects a state with a slice of the wrong shape', () => {
    for (const broken of [
      {sorting: 'name'},
      {sorting: [{id: 'name'}]},
      {columnFilters: [{value: 'x'}]},
      {columnFilters: {}},
      {globalFilter: 3},
      {pageSize: 0},
      {pageSize: 2.5},
      {columnOrder: [1]},
      {columnVisibility: {name: 'no'}},
      {columnVisibility: []},
      {columnSizing: {name: '100'}},
      // A backend can hand over a number JSON cannot hold.
      {columnSizing: {name: Infinity}},
      {columnPinning: {start: 'name'}},
    ]) {
      expect(readViewState({...valid, ...broken})).toBeNull();
    }
  });

  it('reads a 1.x pinning as start and end', () => {
    expect(readViewState({...valid, columnPinning: {left: ['name']}})?.columnPinning).toEqual({
      start: ['name'],
      end: [],
    });
  });
});

describe('viewKey', () => {
  it('gives two states with the same filters in a different order the same key', () => {
    const name = {id: 'name', value: 'acme'};
    const status = {id: 'status', value: ['failed']};
    expect(viewKey({...LIVE, columnFilters: [name, status]}, OPTIONS)).toBe(
      viewKey({...LIVE, columnFilters: [status, name]}, OPTIONS),
    );
  });

  it('ignores the page', () => {
    expect(viewKey({...LIVE, pagination: {pageIndex: 0, pageSize: 50}}, OPTIONS)).toBe(viewKey(LIVE, OPTIONS));
  });

  it('tells apart states that differ in search, sort, filters or page size', () => {
    const key = viewKey(LIVE, OPTIONS);
    expect(viewKey({...LIVE, globalFilter: 'other'}, OPTIONS)).not.toBe(key);
    expect(viewKey({...LIVE, sorting: []}, OPTIONS)).not.toBe(key);
    expect(viewKey({...LIVE, columnFilters: []}, OPTIONS)).not.toBe(key);
    expect(viewKey({...LIVE, pagination: {pageIndex: 3, pageSize: 25}}, OPTIONS)).not.toBe(key);
  });

  it('matches a URL parsed in another key order', () => {
    const fromUrl = {
      pagination: {pageIndex: 3, pageSize: 50},
      columnFilters: [{id: 'status', value: ['failed']}],
      globalFilter: 'acme',
      sorting: [{id: 'created', desc: true}],
    };
    expect(viewKey(fromUrl, OPTIONS)).toBe(viewKey(LIVE, OPTIONS));
  });
});
