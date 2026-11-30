/**
 * The 3.0 features as an admin app meets them: a server-paged table with a `tableId`, `views`
 * on the built-in store and `urlState`, whose page seeds its first query with
 * `getInitialServerState`. The seed has to equal the table's mount emit, or the page fetches twice.
 */
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

import {DataTable} from './DataTable';
import {getInitialServerState} from './getInitialServerState';
import {getSavedViewsStorageKey, getTableStateStorageKey, getViewsStorageKey} from './storage/storageKey';
import {generateTestRoles, render, type TestRole} from './test/test-utils';
import type {DataTableColumnDef, DataTableUrlState, SavedView, SavedViewState, ServerTableState} from './types';

const TABLE_ID = 'roles';
const rows = generateTestRoles(30);

const columns: DataTableColumnDef<TestRole>[] = [
  {id: 'name', accessorKey: 'name', header: 'Name'},
  {
    id: 'roleType',
    accessorKey: 'roleType',
    header: 'Type',
    filterConfig: {
      type: 'select',
      options: [
        {label: 'Admin', value: 'ADMIN'},
        {label: 'Custom', value: 'CUSTOM'},
      ],
    },
  },
];

const view = (patch: Partial<SavedViewState>): SavedViewState => ({
  version: 1,
  sorting: [],
  columnFilters: [],
  globalFilter: '',
  pageSize: 10,
  ...patch,
});

function seedTabs(tabs: readonly SavedView[], activeId: string, stored: readonly SavedView[] = tabs) {
  localStorage.setItem(getSavedViewsStorageKey(TABLE_ID), JSON.stringify({version: 1, views: stored}));
  localStorage.setItem(
    getViewsStorageKey(TABLE_ID),
    JSON.stringify({version: 1, tabs: tabs.map(({id, name, state}) => ({id, name, stored: true, state})), activeId}),
  );
}

const staticUrl = (search: string): DataTableUrlState => ({read: () => new URLSearchParams(search), write: vi.fn()});

/** The page's seed and the table's first emit, for one URL and one set of table props. */
function seedAndEmit(search: string, defaults: Partial<ServerTableState> = {}) {
  const seed = getInitialServerState(TABLE_ID, defaults, {
    search: new URLSearchParams(search),
    columns,
    views: true,
  });
  const onServerStateChange = vi.fn();
  render(
    <DataTable
      tableId={TABLE_ID}
      views
      urlState={staticUrl(search)}
      columns={columns}
      data={rows.slice(0, 10)}
      totalRows={100}
      manualPagination
      manualSorting
      manualFiltering
      initialSorting={defaults.sorting}
      initialFilters={defaults.columnFilters}
      initialGlobalFilter={defaults.globalFilter}
      pageSize={defaults.pagination?.pageSize}
      onServerStateChange={onServerStateChange}
      ariaLabel="Roles"
    />,
  );
  expect(onServerStateChange).toHaveBeenCalledTimes(1);
  return {seed, emit: onServerStateChange.mock.calls[0]?.[0] as ServerTableState};
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('getInitialServerState with views agrees with the mount emit', () => {
  it('on a first visit with nothing stored', () => {
    const {seed, emit} = seedAndEmit('');
    expect(emit).toEqual(seed);
  });

  it('on a first visit with column defaults and initial props', () => {
    const {seed, emit} = seedAndEmit('', {
      pagination: {pageIndex: 0, pageSize: 25},
      sorting: [{id: 'name', desc: true}],
    });
    expect(emit).toEqual(seed);
  });

  it('on a first visit with initial filters and search', () => {
    const {seed, emit} = seedAndEmit('', {
      columnFilters: [{id: 'roleType', value: 'ADMIN'}],
      globalFilter: 'Role 1',
    });
    expect(emit).toEqual(seed);
  });

  it('when the stored #1 entry decides', () => {
    localStorage.setItem(
      getTableStateStorageKey(TABLE_ID),
      JSON.stringify({pageIndex: 2, pageSize: 5, sorting: [{id: 'name', desc: true}], globalFilter: 'Role'}),
    );
    const {seed, emit} = seedAndEmit('');
    expect(emit).toEqual(seed);
  });

  it('when the last active tab decides', () => {
    const tabs = [
      {id: 'a', name: 'A', isDefault: false, state: view({globalFilter: 'Role 1'})},
      {id: 'b', name: 'B', isDefault: false, state: view({columnFilters: [{id: 'roleType', value: 'ADMIN'}]})},
    ];
    seedTabs(tabs, 'b');
    const {seed, emit} = seedAndEmit('');
    expect(emit).toEqual(seed);
  });

  it('when the local default view decides', () => {
    seedTabs(
      [
        {id: 'a', name: 'A', isDefault: true, state: view({globalFilter: 'Role 1'})},
        {id: 'b', name: 'B', isDefault: false, state: view({pageSize: 5})},
      ],
      'b',
    );
    const {seed, emit} = seedAndEmit('');
    expect(emit).toEqual(seed);
  });

  it('when a shared link decides, with a filter, a sort and a page', () => {
    seedTabs([{id: 'a', name: 'A', isDefault: true, state: view({globalFilter: 'Role 1'})}], 'a');
    const {seed, emit} = seedAndEmit('roleType=ADMIN&sort=-name&page=2');
    expect(emit).toEqual(seed);
  });

  it('when a link keeps the search on the device and the default is not the active tab', () => {
    seedTabs(
      [
        {id: 'a', name: 'A', isDefault: true, state: view({globalFilter: 'from the default'})},
        {id: 'b', name: 'B', isDefault: false, state: view({globalFilter: 'from the active tab'})},
      ],
      'b',
    );
    const {seed, emit} = seedAndEmit('roleType=ADMIN&q=~');
    expect(emit).toEqual(seed);
  });

  it('when a view still holds a sort and a filter on a column the table no longer has', () => {
    seedTabs(
      [
        {
          id: 'a',
          name: 'A',
          isDefault: false,
          state: view({sorting: [{id: 'removed', desc: false}], columnFilters: [{id: 'removed', value: 'x'}]}),
        },
      ],
      'a',
    );
    const {seed, emit} = seedAndEmit('');
    expect(emit).toEqual(seed);
  });
});
