/**
 * Saved views wired into the table: the tab in front drives the live state, and the live state
 * flows back into the tab. The strip, the menus and the dialogs have their own tests under
 * `views/`; here it is enough that a switch lands as one state change, the way back/forward does.
 */
import {act, screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

import {DataTable} from './DataTable';
import {DEFAULT_LABELS as L} from './i18n';
import {getDeviceRecordStorageKey, getSavedViewsStorageKey, getTableStateStorageKey} from './storage/storageKey';
import type {TestRole} from './test/test-utils';
import {generateTestRoles, render} from './test/test-utils';
import type {DataTableColumnDef, DataTableUrlState, SavedView, SavedViewState} from './types';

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
        {label: 'Super admin', value: 'SUPER_ADMIN'},
        {label: 'Admin', value: 'ADMIN'},
        {label: 'Custom', value: 'CUSTOM'},
      ],
    },
  },
];

const ADMINS: SavedViewState = {
  version: 1,
  sorting: [],
  columnFilters: [{id: 'roleType', value: 'ADMIN'}],
  globalFilter: '',
  pageSize: 5,
};
const EVERYONE: SavedViewState = {
  version: 1,
  sorting: [{id: 'name', desc: true}],
  columnFilters: [],
  globalFilter: '',
  pageSize: 10,
};

const VIEWS: SavedView[] = [
  {id: 'admins', name: 'Admins', isDefault: false, state: ADMINS},
  {id: 'everyone', name: 'Everyone', isDefault: false, state: EVERYONE},
];

/** Two stored views, both open, Admins in front. */
function seedViews() {
  localStorage.setItem(getSavedViewsStorageKey(TABLE_ID), JSON.stringify({version: 1, views: VIEWS}));
  localStorage.setItem(
    getDeviceRecordStorageKey(TABLE_ID),
    JSON.stringify({
      version: 1,
      tabs: VIEWS.map(({id, name, state}) => ({id, name, stored: true, state})),
      activeId: 'admins',
    }),
  );
}

function readTab(id: string): SavedViewState | undefined {
  const record = JSON.parse(localStorage.getItem(getDeviceRecordStorageKey(TABLE_ID)) ?? 'null') as {
    tabs: {id: string; state: SavedViewState}[];
  } | null;
  return record?.tabs.find((tab) => tab.id === id)?.state;
}

/** An address bar in memory. `navigate` is back, forward or a link. */
function memoryUrl() {
  let params = new URLSearchParams();
  const listeners = new Set<() => void>();
  const adapter = {
    read: vi.fn(() => new URLSearchParams(params)),
    write: vi.fn((next: URLSearchParams) => {
      params = new URLSearchParams(next);
    }),
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  } satisfies DataTableUrlState;
  return {
    adapter,
    search: () => params.toString(),
    navigate(next: string) {
      params = new URLSearchParams(next);
      for (const listener of listeners) listener();
    },
  };
}

// Before, not after: the #1 entry is flushed when the table unmounts, which can land after an
// `afterEach` has cleared storage and leak one test's state into the next.
beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('DataTable views', () => {
  it('a tab switch applies the view in one commit and fires one request', async () => {
    seedViews();
    const onServerStateChange = vi.fn();
    render(
      <DataTable
        tableId={TABLE_ID}
        views
        columns={columns}
        data={rows}
        onServerStateChange={onServerStateChange}
        ariaLabel="Roles"
      />,
    );
    expect(screen.getByRole('tab', {name: 'Admins'})).toHaveAttribute('aria-selected', 'true');
    expect(onServerStateChange).toHaveBeenCalledTimes(1);
    expect(onServerStateChange).toHaveBeenLastCalledWith({
      pagination: {pageIndex: 0, pageSize: 5},
      sorting: [],
      columnFilters: [{id: 'roleType', value: 'ADMIN'}],
      globalFilter: '',
    });

    await userEvent.click(screen.getByRole('tab', {name: 'Everyone'}));
    expect(onServerStateChange).toHaveBeenCalledTimes(2);
    expect(onServerStateChange).toHaveBeenLastCalledWith({
      pagination: {pageIndex: 0, pageSize: 10},
      sorting: [{id: 'name', desc: true}],
      columnFilters: [],
      globalFilter: '',
    });
    // Loading a view never writes it back.
    expect(readTab('everyone')).toEqual(EVERYONE);
  });

  it('a tab switch resets to page 1, clears the selection and replaces the URL', async () => {
    seedViews();
    const user = userEvent.setup();
    const onRowSelectionChange = vi.fn<(selection: Record<string, boolean>) => void>();
    const onServerStateChange = vi.fn();
    const url = memoryUrl();
    render(
      <DataTable
        tableId={TABLE_ID}
        views
        urlState={url.adapter}
        enableRowSelection
        onRowSelectionChange={onRowSelectionChange}
        onServerStateChange={onServerStateChange}
        columns={columns}
        data={rows}
        ariaLabel="Roles"
      />,
    );
    await user.click(screen.getByRole('button', {name: L.nextPage}));
    const [first] = screen.getAllByRole('checkbox', {name: /^Select row/});
    if (!first) throw new Error('no row checkbox');
    await user.click(first);
    expect(Object.keys(onRowSelectionChange.mock.lastCall?.[0] ?? {})).toHaveLength(1);
    url.adapter.write.mockClear();

    await user.click(screen.getByRole('tab', {name: 'Everyone'}));
    expect(onRowSelectionChange).toHaveBeenLastCalledWith({});
    expect(onServerStateChange).toHaveBeenLastCalledWith(
      expect.objectContaining({pagination: {pageIndex: 0, pageSize: 10}}),
    );
    expect(url.adapter.write).toHaveBeenCalledTimes(1);
    expect(url.adapter.write).toHaveBeenLastCalledWith(expect.any(URLSearchParams), {replace: true});
  });

  it('Back after a tab switch goes back to the tab that wrote the entry, and leaves the other alone', async () => {
    seedViews();
    const user = userEvent.setup();
    const url = memoryUrl();
    render(
      <DataTable tableId={TABLE_ID} views urlState={url.adapter} columns={columns} data={rows} ariaLabel="Roles" />,
    );
    const unsorted = url.search();
    // A sort is a step in history; the switch that follows replaces it, so Back lands before the sort.
    await user.click(screen.getByText('Name'));
    await waitFor(() => expect(readTab('admins')?.sorting).toEqual([{id: 'name', desc: false}]));
    await user.click(screen.getByRole('tab', {name: 'Everyone'}));

    act(() => url.navigate(unsorted));

    expect(screen.getAllByRole('tab')).toHaveLength(2);
    expect(screen.getByRole('tab', {name: 'Admins'})).toHaveAttribute('aria-selected', 'true');
    expect(readTab('admins')).toEqual(ADMINS);
    expect(readTab('everyone')).toEqual(EVERYONE);
  });

  it('Back undoes an edit inside the tab that made it, one step at a time, and saves the earlier state', async () => {
    seedViews();
    const user = userEvent.setup();
    const url = memoryUrl();
    const save = vi.fn(async (_tableId: string, view: SavedView) => view);
    const viewStore = {list: vi.fn(async () => VIEWS), save, remove: vi.fn(async () => undefined)};
    render(
      <DataTable
        tableId={TABLE_ID}
        views
        viewStore={viewStore}
        urlState={url.adapter}
        columns={columns}
        data={rows}
        ariaLabel="Roles"
      />,
    );
    const unsorted = url.search();
    await user.click(screen.getByText('Name'));
    await waitFor(() => expect(readTab('admins')?.sorting).toEqual([{id: 'name', desc: false}]));
    const ascending = url.search();
    await user.click(screen.getByText('Name'));
    await waitFor(() => expect(readTab('admins')?.sorting).toEqual([{id: 'name', desc: true}]));

    act(() => url.navigate(ascending));
    expect(readTab('admins')?.sorting).toEqual([{id: 'name', desc: false}]);
    act(() => url.navigate(unsorted));

    expect(screen.getAllByRole('tab')).toHaveLength(2);
    expect(screen.getByRole('tab', {name: 'Admins'})).toHaveAttribute('aria-selected', 'true');
    expect(readTab('admins')).toEqual(ADMINS);
    await waitFor(
      () => expect(save).toHaveBeenLastCalledWith(TABLE_ID, expect.objectContaining({id: 'admins', state: ADMINS})),
      {
        timeout: 2000,
      },
    );
  });

  it('a URL that matches an open tab brings that tab to the front, at the URL’s page', async () => {
    seedViews();
    const user = userEvent.setup();
    const onServerStateChange = vi.fn();
    const url = memoryUrl();
    render(
      <DataTable
        tableId={TABLE_ID}
        views
        urlState={url.adapter}
        onServerStateChange={onServerStateChange}
        columns={columns}
        data={rows}
        ariaLabel="Roles"
      />,
    );
    await user.click(screen.getByRole('button', {name: L.nextPage}));
    const secondPage = url.search();
    await user.click(screen.getByRole('tab', {name: 'Everyone'}));

    act(() => url.navigate(secondPage));

    expect(screen.getByRole('tab', {name: 'Admins'})).toHaveAttribute('aria-selected', 'true');
    expect(onServerStateChange).toHaveBeenLastCalledWith(
      expect.objectContaining({pagination: {pageIndex: 1, pageSize: 5}, columnFilters: ADMINS.columnFilters}),
    );
    expect(readTab('everyone')).toEqual(EVERYONE);
    expect(readTab('admins')).toEqual(ADMINS);
  });

  it('Reset to Default resets the active tab only', async () => {
    seedViews();
    render(<DataTable tableId={TABLE_ID} views columns={columns} data={rows} ariaLabel="Roles" />);
    await userEvent.click(screen.getByRole('button', {name: L.resetToDefault}));
    await waitFor(() => expect(readTab('admins')?.columnFilters).toEqual([]));
    expect(readTab('admins')?.pageSize).not.toBe(5);
    expect(readTab('everyone')).toEqual(EVERYONE);
  });

  it('Reset to column defaults in the tab menu resets that tab', async () => {
    seedViews();
    render(<DataTable tableId={TABLE_ID} views columns={columns} data={rows} ariaLabel="Roles" />);
    await userEvent.click(screen.getByRole('button', {name: L.viewMenu}));
    await userEvent.click(await screen.findByRole('menuitem', {name: L.resetViewToDefaults}));
    await waitFor(() => expect(readTab('admins')?.columnFilters).toEqual([]));
    expect(readTab('everyone')).toEqual(EVERYONE);
  });

  it('duplicates an unnamed tab as another unnamed tab, in front', async () => {
    render(<DataTable tableId={TABLE_ID} views columns={columns} data={rows} ariaLabel="Roles" />);
    await userEvent.click(screen.getByRole('button', {name: L.viewMenu}));
    await userEvent.click(await screen.findByRole('menuitem', {name: L.duplicateView}));
    // A draft has no name to copy, so the copy is a draft too, and nothing is sent to the store.
    await waitFor(() => expect(screen.getAllByRole('tab', {name: L.untitledView})).toHaveLength(2));
    expect(screen.getAllByRole('tab')[1]).toHaveAttribute('aria-selected', 'true');
  });

  it('brings an open tab to the front from the saved views menu', async () => {
    seedViews();
    render(<DataTable tableId={TABLE_ID} views columns={columns} data={rows} ariaLabel="Roles" />);
    await userEvent.click(screen.getByRole('button', {name: L.savedViews}));
    const open = await screen.findByRole('list', {name: L.viewsOpenInTabs});
    await userEvent.click(within(open).getByRole('button', {name: 'Everyone'}));
    await waitFor(() => expect(screen.getByRole('tab', {name: 'Everyone'})).toHaveAttribute('aria-selected', 'true'));
  });

  it('keeps mirroring the live state into the #1 entry', async () => {
    seedViews();
    render(<DataTable tableId={TABLE_ID} views columns={columns} data={rows} ariaLabel="Roles" />);
    await userEvent.click(screen.getByText('Name'));
    const sorted = [{id: 'name', desc: false}];
    await waitFor(() => expect(readTab('admins')?.sorting).toEqual(sorted));
    // The #1 entry is written on its own debounce.
    const readEntry = () =>
      JSON.parse(localStorage.getItem(getTableStateStorageKey(TABLE_ID)) ?? 'null') as {
        sorting: unknown;
        columnFilters: unknown;
      } | null;
    await waitFor(() => expect(readEntry()?.sorting).toEqual(sorted));
    expect(readEntry()?.columnFilters).toEqual(ADMINS.columnFilters);
  });

  it('renders as before when views is not set', () => {
    seedViews();
    const getItem = vi.spyOn(Storage.prototype, 'getItem');
    render(<DataTable tableId={TABLE_ID} columns={columns} data={rows} ariaLabel="Roles" />);
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
    expect(screen.getByText('Role 1')).toBeInTheDocument();
    // Views off reads neither the stored views nor the device record.
    const read = getItem.mock.calls.map(([key]) => key);
    expect(read).not.toContain(getSavedViewsStorageKey(TABLE_ID));
    expect(read).not.toContain(getDeviceRecordStorageKey(TABLE_ID));
  });
});
