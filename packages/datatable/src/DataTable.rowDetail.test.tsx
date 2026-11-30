/**
 * The detail panel wired into the table: what opens it, what it marks, and where focus goes when
 * it closes. The panel itself and the stepping rules have their own tests under `rowDetail/`.
 */
import {Button, Menu, MenuItem, TextField} from '@mui/material';
import {act, screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {useState} from 'react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

import {DataTable} from './DataTable';
import {getDeviceRecordStorageKey, getSavedViewsStorageKey} from './storage/storageKey';
import type {TestRole} from './test/test-utils';
import {generateTestRoles, render} from './test/test-utils';
import type {
  DataTableColumnDef,
  DataTableProps,
  DataTableUrlState,
  RowAction,
  SavedView,
  SavedViewState,
} from './types';

const rows = generateTestRoles(30);

const columns: DataTableColumnDef<TestRole>[] = [
  {id: 'name', accessorKey: 'name', header: 'Name'},
  {id: 'roleType', accessorKey: 'roleType', header: 'Type'},
];

const detailOf = (role: TestRole) => <p>{`Detail of ${role.name}`}</p>;

function renderTable(props: Partial<DataTableProps<TestRole>> = {}) {
  return render(
    <DataTable
      columns={columns}
      data={rows}
      pageSize={10}
      getRowId={(role) => role.id}
      renderRowDetail={detailOf}
      ariaLabel="Roles"
      {...props}
    />,
  );
}

/** The same table as `renderTable`, for a `rerender`. */
const tableOf = (props: Partial<DataTableProps<TestRole>> = {}) => (
  <DataTable
    columns={columns}
    data={rows}
    pageSize={10}
    getRowId={(role) => role.id}
    renderRowDetail={detailOf}
    ariaLabel="Roles"
    {...props}
  />
);

/** A refetch that dropped Role 3. */
const withoutRole3 = rows.filter((role) => role.name !== 'Role 3');

const panel = () => screen.getByRole('dialog', {name: 'Row detail'});

/** What the table shows, which takes focus when the row the panel closed on is gone. */
const content = () => screen.getByTestId('data-table-content');

/** A table row by its name cell. The open panel hides the table from the accessibility tree. */
const rowOf = (name: string) => screen.getByRole('row', {name: new RegExp(`^${name} `), hidden: true});

/** An address bar in memory. `navigate` is back, forward or a link. */
function memoryUrl() {
  let params = new URLSearchParams();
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

/** Force every media query to match so the DataTable renders its card view. */
function mockMobileViewport() {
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
}

/** A panel body with a select and a menu, both of which use the arrow keys themselves. */
function DetailWithControls({role}: {readonly role: TestRole}) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  return (
    <>
      <p>{`Detail of ${role.name}`}</p>
      <TextField select label="Status" defaultValue="a">
        <MenuItem value="a">Active</MenuItem>
        <MenuItem value="b">Blocked</MenuItem>
      </TextField>
      <Button onClick={(event) => setAnchor(event.currentTarget)}>More</Button>
      <Menu open={anchor !== null} anchorEl={anchor} onClose={() => setAnchor(null)}>
        <MenuItem>Archive</MenuItem>
        <MenuItem>Delete</MenuItem>
      </Menu>
    </>
  );
}

const scrollIntoView = vi.fn<(options?: ScrollIntoViewOptions) => void>();

beforeEach(() => {
  localStorage.clear();
  // jsdom has no layout, so it has no scrollIntoView either.
  Element.prototype.scrollIntoView = scrollIntoView;
  scrollIntoView.mockClear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('DataTable row detail', () => {
  it('opens on a row click when onRowClick is not set', async () => {
    renderTable();
    await userEvent.click(screen.getByText('Role 3'));

    const dialog = within(panel());
    expect(dialog.getByRole('heading', {name: 'Role 3'})).toBeInTheDocument();
    expect(dialog.getByText('3 of 30')).toBeInTheDocument();
    expect(dialog.getByText('Detail of Role 3')).toBeInTheDocument();
  });

  it('leaves the click to onRowClick when both are set', async () => {
    const onRowClick = vi.fn();
    renderTable({onRowClick});
    await userEvent.click(screen.getByText('Role 3'));

    expect(onRowClick).toHaveBeenCalledWith(rows[2]);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('opens from a row action through context.openRowDetail', async () => {
    const onRowClick = vi.fn();
    const onClick = vi.fn<RowAction<TestRole>['onClick']>((_role, {openRowDetail}) => openRowDetail());
    renderTable({onRowClick, rowActions: [{id: 'open', label: 'Open', onClick}]});
    await userEvent.click(within(rowOf('Role 2')).getByRole('button', {name: 'Actions'}));
    await userEvent.click(screen.getByRole('menuitem', {name: 'Open'}));

    expect(onClick).toHaveBeenCalledWith(rows[1], expect.objectContaining({openRowDetail: expect.any(Function)}));
    expect(within(panel()).getByRole('heading', {name: 'Role 2'})).toBeInTheDocument();
    expect(onRowClick).not.toHaveBeenCalled();
  });

  it('leaves the table content out of focus without renderRowDetail', () => {
    renderTable({renderRowDetail: undefined});
    expect(content()).not.toHaveAttribute('tabindex');
  });

  it('a row action opens nothing without renderRowDetail', async () => {
    const onClick = vi.fn<RowAction<TestRole>['onClick']>((_role, {openRowDetail}) => openRowDetail());
    renderTable({renderRowDetail: undefined, rowActions: [{id: 'open', label: 'Open', onClick}]});
    await userEvent.click(within(rowOf('Role 2')).getByRole('button', {name: 'Actions'}));
    await userEvent.click(screen.getByRole('menuitem', {name: 'Open'}));

    expect(onClick).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('marks the open row with aria-current and scrolls it into view on each step', async () => {
    renderTable();
    await userEvent.click(screen.getByText('Role 3'));
    expect(rowOf('Role 3')).toHaveAttribute('aria-current', 'true');
    expect(scrollIntoView).toHaveBeenLastCalledWith({block: 'nearest'});
    expect(scrollIntoView.mock.contexts.at(-1)).toBe(rowOf('Role 3'));

    await userEvent.keyboard('j');
    expect(within(panel()).getByText('4 of 30')).toBeInTheDocument();
    expect(rowOf('Role 4')).toHaveAttribute('aria-current', 'true');
    expect(rowOf('Role 3')).not.toHaveAttribute('aria-current');
    expect(scrollIntoView.mock.contexts.at(-1)).toBe(rowOf('Role 4'));
  });

  it('steps across a client page and back', async () => {
    renderTable();
    await userEvent.click(screen.getByText('Role 10'));
    await userEvent.keyboard('j');

    expect(await within(panel()).findByText('11 of 30')).toBeInTheDocument();
    expect(rowOf('Role 11')).toHaveAttribute('aria-current', 'true');
    await userEvent.keyboard('k');
    expect(await within(panel()).findByText('10 of 30')).toBeInTheDocument();
  });

  it('returns focus to the row on close', async () => {
    renderTable();
    await userEvent.click(screen.getByText('Role 3'));
    await userEvent.keyboard('j');
    await userEvent.keyboard('{Escape}');

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('row', {name: /^Role 4 /})).toHaveFocus();
    expect(screen.getByRole('row', {name: /^Role 4 /})).not.toHaveAttribute('aria-current');
  });

  it('a closed panel opens again on another row, and its focus return follows it', async () => {
    renderTable();
    await userEvent.click(screen.getByText('Role 3'));
    await userEvent.click(within(panel()).getByRole('button', {name: 'Close'}));
    await waitFor(() => expect(rowOf('Role 3')).toHaveFocus());

    await userEvent.click(screen.getByText('Role 5'));
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(rowOf('Role 5')).toHaveFocus());
  });

  it('a focus returned on close is not taken again when the row remounts', async () => {
    renderTable();
    await userEvent.click(screen.getByRole('button', {name: 'Next page'}));
    await userEvent.click(screen.getByText('Role 13'));
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(rowOf('Role 13')).toHaveFocus());

    // Away to page 1 and back: Role 13 mounts again, and page 3 keeps "Next page" enabled.
    await userEvent.click(screen.getByRole('button', {name: 'Previous page'}));
    await userEvent.click(screen.getByRole('button', {name: 'Next page'}));

    expect(rowOf('Role 13')).toBeInTheDocument();
    expect(screen.getByRole('button', {name: 'Next page'})).toHaveFocus();
  });

  it('puts focus on the table when the row it closed on has gone', async () => {
    const {rerender} = renderTable();
    await userEvent.click(screen.getByText('Role 3'));
    rerender(tableOf({data: withoutRole3}));
    await userEvent.keyboard('{Escape}');

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(content()).toHaveFocus());
  });

  it('a closed row that went and came back does not take focus', async () => {
    const {rerender} = renderTable();
    await userEvent.click(screen.getByText('Role 3'));
    rerender(tableOf({data: withoutRole3}));
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    rerender(tableOf());

    expect(rowOf('Role 3')).not.toHaveFocus();
    expect(content()).toHaveFocus();
  });

  it('a row action that opens the panel after its row has gone does nothing', async () => {
    let openLater = () => {};
    const rowActions: RowAction<TestRole>[] = [
      {
        id: 'save',
        label: 'Save',
        onClick: (_role, {openRowDetail}) => {
          openLater = openRowDetail;
        },
      },
    ];
    const {rerender} = renderTable({rowActions});
    await userEvent.click(within(rowOf('Role 3')).getByRole('button', {name: 'Actions'}));
    await userEvent.click(screen.getByRole('menuitem', {name: 'Save'}));
    // The handler awaited a save, and the refetch after it dropped the row.
    rerender(tableOf({rowActions, data: withoutRole3}));

    act(() => openLater());

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('steps through the rows inside groups only, and counts the same rows', async () => {
    renderTable({enableGrouping: true, initialGrouping: ['roleType'], enableExpanding: true});
    // The first group open: its ten roles, then the two closed groups, ten rows to a page.
    await userEvent.click(screen.getAllByRole('button', {name: 'Expand row'})[0]);
    await userEvent.click(screen.getByText('Role 1'));
    expect(within(panel()).getByText('1 of 10')).toBeInTheDocument();

    // Role 25 ends the first page under the group row; Role 28 is alone on the next.
    for (let step = 0; step < 9; step++) await userEvent.keyboard('j');
    // Grouping puts the role type first, so the heading reads the group; the body names the role.
    expect(await within(panel()).findByText('Detail of Role 28')).toBeInTheDocument();
    expect(within(panel()).getByText('10 of 10')).toBeInTheDocument();
    await userEvent.keyboard('j');
    expect(within(panel()).getByText('Detail of Role 28')).toBeInTheDocument();
  });

  it('leaves the arrow keys to a select and a menu inside the panel', async () => {
    renderTable({renderRowDetail: (role) => <DetailWithControls role={role} />});
    await userEvent.click(screen.getByText('Role 3'));

    screen.getByRole('combobox', {name: 'Status'}).focus();
    await userEvent.keyboard('{ArrowDown}');
    expect(await screen.findByRole('listbox')).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
    expect(within(panel()).getByText('3 of 30')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', {name: 'More'}));
    await screen.findByRole('menu');
    await userEvent.keyboard('{ArrowDown}');
    await userEvent.keyboard('j');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    expect(within(panel()).getByText('3 of 30')).toBeInTheDocument();
  });

  it('follows rows by their own id in server mode without getRowId, and does not warn', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const props = {getRowId: undefined, manualPagination: true, totalRows: 30} as const;
    const {rerender} = renderTable({...props, data: rows.slice(0, 10)});
    await userEvent.click(screen.getByText('Role 3'));

    // A refetch that reorders the page leaves the panel on the same record.
    rerender(
      <DataTable
        columns={columns}
        data={rows.slice(0, 10).toReversed()}
        pageSize={10}
        renderRowDetail={detailOf}
        ariaLabel="Roles"
        {...props}
      />,
    );

    expect(within(panel()).getByRole('heading', {name: 'Role 3'})).toBeInTheDocument();
    expect(warn).not.toHaveBeenCalledWith(expect.stringContaining('getRowId'));
    warn.mockRestore();
  });

  it('a sort from Back closes the panel and puts focus on the table, not the row', async () => {
    const url = memoryUrl();
    renderTable({urlState: url.adapter});
    await userEvent.click(screen.getByText('Role 3'));

    // The modal panel keeps the header out of reach, so the sort comes in through the address bar.
    act(() => url.navigate('sort=-name'));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    // The user did not close it, so focus goes to the table rather than a row they did not pick.
    await waitFor(() => expect(content()).toHaveFocus());
  });

  it('opens on a card tap when renderRowDetail is set and cardTapAction is unset', async () => {
    mockMobileViewport();
    renderTable();
    await userEvent.click(screen.getByText('Role 2'));

    expect(panel()).toHaveStyle({width: '100%', height: '100%'});
    expect(within(panel()).getByRole('heading', {name: 'Role 2'})).toBeInTheDocument();
  });

  it('returns focus to the card in card view', async () => {
    mockMobileViewport();
    renderTable();
    await userEvent.click(screen.getByText('Role 2'));
    await userEvent.keyboard('{Escape}');

    await waitFor(() => expect(screen.getByRole('group', {name: 'Role 2'})).toHaveFocus());
  });

  it('opens from a focused card on Enter', async () => {
    mockMobileViewport();
    renderTable();
    screen.getByRole('group', {name: 'Role 2'}).focus();
    await userEvent.keyboard('{Enter}');

    expect(within(panel()).getByRole('heading', {name: 'Role 2'})).toBeInTheDocument();
  });

  it('a tab switch from Back closes the panel', async () => {
    const admins: SavedViewState = {
      version: 1,
      sorting: [],
      columnFilters: [{id: 'roleType', value: 'ADMIN'}],
      globalFilter: '',
      pageSize: 5,
    };
    const everyone: SavedViewState = {version: 1, sorting: [], columnFilters: [], globalFilter: '', pageSize: 10};
    const views: SavedView[] = [
      {id: 'admins', name: 'Admins', isDefault: false, state: admins},
      {id: 'everyone', name: 'Everyone', isDefault: false, state: everyone},
    ];
    localStorage.setItem(getSavedViewsStorageKey('roles'), JSON.stringify({version: 1, views}));
    localStorage.setItem(
      getDeviceRecordStorageKey('roles'),
      JSON.stringify({
        version: 1,
        tabs: views.map(({id, name, state}) => ({id, name, stored: true, state})),
        activeId: 'admins',
      }),
    );
    const url = memoryUrl();
    renderTable({tableId: 'roles', views: true, urlState: url.adapter});
    const onAdmins = url.search();
    // A sort is a step in history; the switch that follows replaces it, so Back lands on Admins.
    await userEvent.click(screen.getByText('Name'));
    await userEvent.click(screen.getByRole('tab', {name: 'Everyone'}));
    await userEvent.click(screen.getByText('Role 1'));
    expect(panel()).toBeInTheDocument();

    act(() => url.navigate(onAdmins));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('tab', {name: 'Admins'})).toHaveAttribute('aria-selected', 'true');
  });
});
