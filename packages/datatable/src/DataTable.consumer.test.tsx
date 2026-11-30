/**
 * The 3.0 features as an admin app meets them: a server-paged table with a `tableId`, `views`
 * on the built-in store and `urlState`, whose page seeds its first query with
 * `getInitialServerState`. The seed has to equal the table's mount emit, or the page fetches twice.
 */
import {act, screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {useEffect, useState} from 'react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

import {DataTable} from './DataTable';
import {getInitialServerState} from './getInitialServerState';
import {DEFAULT_LABELS as L} from './i18n';
import {getSavedViewsStorageKey, getTableStateStorageKey, getViewsStorageKey} from './storage/storageKey';
import {generateTestRoles, render, type TestRole} from './test/test-utils';
import type {
  DataTableColumnDef,
  DataTableProps,
  DataTableUrlState,
  DataTableViewStore,
  SavedView,
  SavedViewState,
  ServerTableState,
} from './types';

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

const viewState = (patch: Partial<SavedViewState>): SavedViewState => ({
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
  // jsdom has no layout, so it has no scrollIntoView either.
  Element.prototype.scrollIntoView = vi.fn();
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
      {id: 'a', name: 'A', isDefault: false, state: viewState({globalFilter: 'Role 1'})},
      {id: 'b', name: 'B', isDefault: false, state: viewState({columnFilters: [{id: 'roleType', value: 'ADMIN'}]})},
    ];
    seedTabs(tabs, 'b');
    const {seed, emit} = seedAndEmit('');
    expect(emit).toEqual(seed);
  });

  it('when the local default view decides', () => {
    seedTabs(
      [
        {id: 'a', name: 'A', isDefault: true, state: viewState({globalFilter: 'Role 1'})},
        {id: 'b', name: 'B', isDefault: false, state: viewState({pageSize: 5})},
      ],
      'b',
    );
    const {seed, emit} = seedAndEmit('');
    expect(emit).toEqual(seed);
  });

  it('when a shared link decides, with a filter, a sort and a page', () => {
    seedTabs([{id: 'a', name: 'A', isDefault: true, state: viewState({globalFilter: 'Role 1'})}], 'a');
    const {seed, emit} = seedAndEmit('roleType=ADMIN&sort=-name&page=2');
    expect(emit).toEqual(seed);
  });

  it('when a link keeps the search on the device and the default is not the active tab', () => {
    seedTabs(
      [
        {id: 'a', name: 'A', isDefault: true, state: viewState({globalFilter: 'from the default'})},
        {id: 'b', name: 'B', isDefault: false, state: viewState({globalFilter: 'from the active tab'})},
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
          state: viewState({sorting: [{id: 'removed', desc: false}], columnFilters: [{id: 'removed', value: 'x'}]}),
        },
      ],
      'a',
    );
    const {seed, emit} = seedAndEmit('');
    expect(emit).toEqual(seed);
  });
});

/**
 * A server-paged page as an app writes it: the table reports its state, the "server" answers a
 * tick later, and the last page stays on screen meanwhile, as TanStack Query's placeholder data does.
 */
function ServerRoles(props: Partial<DataTableProps<TestRole>>) {
  const [state, setState] = useState<ServerTableState | null>(null);
  const [data, setData] = useState(rows.slice(0, 10));
  useEffect(() => {
    if (!state) return undefined;
    const {pageIndex, pageSize} = state.pagination;
    const timer = setTimeout(() => setData(rows.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize)), 20);
    return () => clearTimeout(timer);
  }, [state]);
  return (
    <DataTable
      columns={columns}
      data={data}
      totalRows={rows.length}
      manualPagination
      manualSorting
      manualFiltering
      pageSize={10}
      getRowId={(role) => role.id}
      renderRowDetail={(role) => <p>{`Detail of ${role.name}`}</p>}
      onServerStateChange={setState}
      ariaLabel="Roles"
      {...props}
    />
  );
}

const panel = () => screen.getByRole('dialog', {name: 'Row detail'});
const rowOf = (name: string) => screen.getByRole('row', {name: new RegExp(`^${name} `), hidden: true});

describe('row detail on a server-paged table', () => {
  it('steps across server pages with the count over every row, and back', async () => {
    render(<ServerRoles />);
    await userEvent.click(screen.getByText('Role 10'));
    expect(within(panel()).getByText('10 of 30')).toBeInTheDocument();

    await userEvent.keyboard('j');
    expect(await within(panel()).findByText('Detail of Role 11')).toBeInTheDocument();
    expect(within(panel()).getByText('11 of 30')).toBeInTheDocument();
    expect(rowOf('Role 11')).toHaveAttribute('aria-current', 'true');

    await userEvent.keyboard('k');
    expect(await within(panel()).findByText('Detail of Role 10')).toBeInTheDocument();
    expect(within(panel()).getByText('10 of 30')).toBeInTheDocument();
  });

  it('returns focus to the row on Escape after a page crossing', async () => {
    render(<ServerRoles />);
    await userEvent.click(screen.getByText('Role 10'));
    await userEvent.keyboard('j');
    await within(panel()).findByText('Detail of Role 11');
    await userEvent.keyboard('{Escape}');

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(rowOf('Role 11')).toHaveFocus());
  });

  it('does not step past the last row of the last server page', async () => {
    render(<ServerRoles />);
    await userEvent.click(screen.getByRole('button', {name: 'Next page'}));
    await userEvent.click(screen.getByRole('button', {name: 'Next page'}));
    await userEvent.click(await screen.findByText('Role 30'));

    expect(within(panel()).getByText('30 of 30')).toBeInTheDocument();
    expect(within(panel()).getByRole('button', {name: 'Next row'})).toBeDisabled();
  });
});

/** An address bar in memory. `navigate` is back, forward or a link. */
function memoryUrl(initial = '') {
  let params = new URLSearchParams(initial);
  const listeners = new Set<() => void>();
  const adapter = {
    read: () => new URLSearchParams(params),
    write: (next: URLSearchParams) => {
      params = new URLSearchParams(next);
    },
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

/** A remote store whose `list()` answers when the test says so. */
function pendingStore() {
  let answer: ((views: SavedView[]) => void) | undefined;
  const store: DataTableViewStore = {
    list: () =>
      new Promise<SavedView[]>((resolve) => {
        answer = resolve;
      }),
    save: (_key, saved) => Promise.resolve(saved),
    remove: () => Promise.resolve(),
  };
  return {store, answer: (views: SavedView[]) => answer?.(views)};
}

const REMOTE_DEFAULT: SavedView = {
  id: 'custom',
  name: 'Custom',
  isDefault: true,
  state: viewState({columnFilters: [{id: 'roleType', value: 'CUSTOM'}]}),
};

describe('urlState with views, as a router drives it', () => {
  it('a shared link opened while the remote list is pending stays put when the default arrives', async () => {
    const {store, answer} = pendingStore();
    const onServerStateChange = vi.fn();
    render(
      <DataTable
        tableId={TABLE_ID}
        views
        viewStore={store}
        urlState={memoryUrl('roleType=ADMIN').adapter}
        columns={columns}
        data={rows}
        onServerStateChange={onServerStateChange}
        ariaLabel="Roles"
      />,
    );
    await act(async () => answer([REMOTE_DEFAULT]));

    expect(onServerStateChange).toHaveBeenLastCalledWith(
      expect.objectContaining({columnFilters: [{id: 'roleType', value: 'ADMIN'}]}),
    );
  });

  it('a URL that arrives while the remote list is pending is not overridden by the default', async () => {
    const {store, answer} = pendingStore();
    const url = memoryUrl();
    const onServerStateChange = vi.fn();
    render(
      <DataTable
        tableId={TABLE_ID}
        views
        viewStore={store}
        urlState={url.adapter}
        columns={columns}
        data={rows}
        onServerStateChange={onServerStateChange}
        ariaLabel="Roles"
      />,
    );
    act(() => url.navigate('roleType=ADMIN'));
    await act(async () => answer([REMOTE_DEFAULT]));

    expect(onServerStateChange).toHaveBeenLastCalledWith(
      expect.objectContaining({columnFilters: [{id: 'roleType', value: 'ADMIN'}]}),
    );
    expect(url.search()).toBe('roleType=ADMIN');
  });

  it('reads a shared link whose select value holds a comma', () => {
    const withComma: DataTableColumnDef<TestRole>[] = [
      columns[0],
      {
        id: 'roleType',
        accessorKey: 'roleType',
        header: 'Type',
        filterConfig: {
          type: 'select',
          options: [
            {label: 'Admin, read only', value: 'ADMIN,RO'},
            {label: 'Custom', value: 'CUSTOM'},
          ],
        },
      },
    ];
    const url = memoryUrl();
    const {unmount} = render(
      <DataTable
        tableId={TABLE_ID}
        views
        urlState={url.adapter}
        columns={withComma}
        data={rows}
        initialFilters={[{id: 'roleType', value: ['ADMIN,RO', 'CUSTOM']}]}
        ariaLabel="Roles"
      />,
    );
    const shared = url.search();
    unmount();
    localStorage.clear();

    const onServerStateChange = vi.fn();
    render(
      <DataTable
        tableId={TABLE_ID}
        views
        urlState={memoryUrl(shared).adapter}
        columns={withComma}
        data={rows}
        onServerStateChange={onServerStateChange}
        ariaLabel="Roles"
      />,
    );
    expect(onServerStateChange).toHaveBeenCalledWith(
      expect.objectContaining({columnFilters: [{id: 'roleType', value: ['ADMIN,RO', 'CUSTOM']}]}),
    );
  });
});

describe('views on the built-in store, as an app lives with it', () => {
  it('keeps two tables on one page apart', async () => {
    const user = userEvent.setup();
    render(
      <>
        <DataTable tableId="orders" views columns={columns} data={rows} ariaLabel="Orders" />
        <DataTable tableId="customers" views columns={columns} data={rows} ariaLabel="Customers" />
      </>,
    );
    const [orders] = screen.getAllByRole('textbox', {name: L.globalSearch});
    await user.type(orders, 'Role 1');
    await waitFor(() => expect(localStorage.getItem(getViewsStorageKey('orders'))).toContain('Role 1'));
    expect(localStorage.getItem(getViewsStorageKey('customers')) ?? '').not.toContain('Role 1');
  });

  it('keeps working, and writes again, when storage is cleared while the table is open', async () => {
    const user = userEvent.setup();
    const {unmount} = render(<DataTable tableId={TABLE_ID} views columns={columns} data={rows} ariaLabel="Roles" />);
    localStorage.clear();
    await user.type(screen.getByRole('textbox', {name: L.globalSearch}), 'Role 2');
    await waitFor(() => expect(localStorage.getItem(getViewsStorageKey(TABLE_ID))).toContain('Role 2'));
    unmount();

    render(<DataTable tableId={TABLE_ID} views columns={columns} data={rows} ariaLabel="Roles" />);
    expect(screen.getByRole('textbox', {name: L.globalSearch})).toHaveValue('Role 2');
  });
});

/** A route such as `/roles/:roleId` that the panel keeps in step: the param is the open row. */
function RoutedRoles({initialId = null, ...props}: Partial<DataTableProps<TestRole>> & {initialId?: string | null}) {
  const [roleId, setRoleId] = useState<string | null>(initialId);
  return (
    <>
      <output aria-label="Route">{roleId ?? 'none'}</output>
      <button type="button" onClick={() => setRoleId(null)}>
        Back to the list
      </button>
      <button type="button" onClick={() => setRoleId('role-4')}>
        Link to Role 4
      </button>
      <ServerRoles rowDetailId={roleId} onRowDetailChange={(id) => setRoleId(id)} {...props} />
    </>
  );
}

const route = () => screen.getByRole('status', {name: 'Route', hidden: true});

describe('row detail controlled by the route', () => {
  it('opens a deep link to a row on the page, with its place in the list', () => {
    render(<RoutedRoles initialId="role-3" />);
    expect(within(panel()).getByRole('heading', {name: 'Role 3'})).toBeInTheDocument();
    expect(within(panel()).getByText('3 of 30')).toBeInTheDocument();
    expect(rowOf('Role 3')).toHaveAttribute('aria-current', 'true');
  });

  it('opens a deep link to a row on another page from the record the app fetched', () => {
    render(<RoutedRoles initialId="role-25" rowDetailRow={rows[24]} />);
    expect(within(panel()).getByRole('heading', {name: 'Role 25'})).toBeInTheDocument();
    expect(within(panel()).getByText('Detail of Role 25')).toBeInTheDocument();
    expect(within(panel()).getByText('- of 30')).toBeInTheDocument();
    expect(within(panel()).getByRole('button', {name: 'Next row'})).toBeDisabled();
    expect(route()).toHaveTextContent('role-25');
  });

  it('writes a click, J across a server page and Escape to the route, and returns focus to the row', async () => {
    render(<RoutedRoles />);
    await userEvent.click(screen.getByText('Role 10'));
    expect(route()).toHaveTextContent('role-10');

    await userEvent.keyboard('j');
    expect(await within(panel()).findByText('Detail of Role 11')).toBeInTheDocument();
    // The route is written once the next page has loaded, which can trail the heading under load.
    await waitFor(() => expect(route()).toHaveTextContent('role-11'));
    expect(within(panel()).getByText('11 of 30')).toBeInTheDocument();

    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(route()).toHaveTextContent('none');
    await waitFor(() => expect(rowOf('Role 11')).toHaveFocus());
  });

  it('follows a route change: another row, then closed, with focus on the table', async () => {
    render(<RoutedRoles initialId="role-2" />);
    await userEvent.click(screen.getByRole('button', {name: 'Link to Role 4', hidden: true}));
    expect(within(panel()).getByRole('heading', {name: 'Role 4'})).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', {name: 'Back to the list', hidden: true}));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByTestId('data-table-content')).toHaveFocus());
  });

  it('closes on a search and clears the route', async () => {
    const user = userEvent.setup();
    render(<RoutedRoles initialId="role-2" />);
    await user.click(within(panel()).getByRole('button', {name: 'Close'}));
    await user.type(screen.getByRole('textbox', {name: L.globalSearch, hidden: true}), 'Role');
    await user.click(screen.getByText('Role 5'));
    expect(route()).toHaveTextContent('role-5');

    await user.type(screen.getByRole('textbox', {name: L.globalSearch, hidden: true}), ' 1');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(route()).toHaveTextContent('none');
  });

  it('writes a row action opening the panel to the route', async () => {
    const onRowClick = vi.fn();
    render(
      <RoutedRoles
        onRowClick={onRowClick}
        rowActions={[{id: 'open', label: 'Open', onClick: (_role, {openRowDetail}) => openRowDetail()}]}
      />,
    );
    await userEvent.click(within(rowOf('Role 2')).getByRole('button', {name: 'Actions'}));
    await userEvent.click(screen.getByRole('menuitem', {name: 'Open'}));
    expect(route()).toHaveTextContent('role-2');
    expect(onRowClick).not.toHaveBeenCalled();
  });

  it('opens a deep link on a phone, full screen over the cards', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockImplementation((query: string) => ({
        matches: query.includes('max-width'),
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    );
    render(<RoutedRoles initialId="role-3" />);
    expect(within(panel()).getByText('3 of 30')).toBeInTheDocument();
    vi.unstubAllGlobals();
  });
});
