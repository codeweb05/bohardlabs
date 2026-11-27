/**
 * The header's less-travelled paths: a sticky header over the select, expand and actions
 * columns, a column the provider marks hidden, a grouped column's placeholder, and a sort
 * label that changes after mount.
 *
 * Rendered directly for the first three. Through `DataTable` the select and expand headers
 * are always frozen, and the frozen styles are appended after the sticky ones, so what the
 * sticky header itself contributes is only visible on a bare `TableHeader`. `DataTable`
 * also hides a column in the table instance and in the provider at once, and its column
 * type has no `columns` key, so neither a visibility mismatch nor a header group can be
 * produced from there.
 */
import type {ColumnDef} from '@tanstack/react-table';
import {useTable} from '@tanstack/react-table';
import {within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import {DataTable} from '../DataTable';
import {DataTableProvider} from '../DataTableContext';
import type {TestRole} from '../test/test-utils';
import {generateTestRoles, render, screen, CORE_ROW_MODEL_ONLY} from '../test/test-utils';
import type {DataTableColumnDef, RowData} from '../types';
import type {DataTableFeatures} from './features';
import {dataTableFeatures} from './features';
import {TableHeader} from './TableHeader';

interface Item extends RowData {
  readonly id: number;
  readonly name: string;
  readonly email: string;
}

const data: Item[] = [{id: 1, name: 'Detergent', email: 'ada@example.com'}];

const nameColumn: ColumnDef<DataTableFeatures, Item> = {id: 'name', accessorKey: 'name', header: 'Name'};
const emailColumn: ColumnDef<DataTableFeatures, Item> = {id: 'email', accessorKey: 'email', header: 'Email'};

interface HarnessProps {
  readonly columns: ColumnDef<DataTableFeatures, Item>[];
  readonly stickyHeader?: boolean;
  readonly columnVisibility?: Record<string, boolean>;
}

function Harness({columns, stickyHeader, columnVisibility}: Readonly<HarnessProps>) {
  'use no memo';
  const table = useTable({features: dataTableFeatures, ...CORE_ROW_MODEL_ONLY, data, columns});

  return (
    <DataTableProvider table={table} density="comfortable" setDensity={() => {}} columnVisibility={columnVisibility}>
      <table>
        <TableHeader table={table} stickyHeader={stickyHeader} />
      </table>
    </DataTableProvider>
  );
}

/** The select and expand headers have no name of their own, so they are found by what they hold. */
function chromeHeaders(): {selectHeader: HTMLElement; expandHeader: HTMLElement} {
  const [selectHeader, expandHeader] = screen.getAllByRole('columnheader');
  expect(within(selectHeader).getByRole('checkbox', {name: 'Select all rows'})).toBeInTheDocument();
  expect(within(expandHeader).getByRole('button', {name: 'Expand All'})).toBeInTheDocument();
  return {selectHeader, expandHeader};
}

describe('TableHeader, sticky header over the chrome columns', () => {
  const chrome = (id: string): ColumnDef<DataTableFeatures, Item> => ({id, header: () => null, cell: () => null});

  it('keeps the select, expand and actions headers above the rows scrolling under them', () => {
    render(<Harness columns={[chrome('select'), chrome('expand'), nameColumn, chrome('actions')]} stickyHeader />);

    const {selectHeader, expandHeader} = chromeHeaders();

    expect(selectHeader).toHaveStyle({position: 'sticky', zIndex: '10'});
    // The expand column sits after the 48px select column.
    expect(expandHeader).toHaveStyle({position: 'sticky', zIndex: '10', left: '48px'});
    expect(screen.getByRole('columnheader', {name: 'Actions'})).toHaveStyle({position: 'sticky', zIndex: '10'});
  });

  it('leaves them in the normal flow when the header is not sticky', () => {
    render(<Harness columns={[chrome('select'), chrome('expand'), nameColumn, chrome('actions')]} />);

    const {selectHeader, expandHeader} = chromeHeaders();

    expect(selectHeader).not.toHaveStyle({position: 'sticky'});
    expect(expandHeader).not.toHaveStyle({position: 'sticky'});
    expect(screen.getByRole('columnheader', {name: 'Actions'})).not.toHaveStyle({position: 'sticky'});
  });
});

describe('TableHeader, visibility from the provider', () => {
  it('renders no header for a column the provider marks hidden', () => {
    // The table instance still lists the column here. The provider is the source the
    // compiler can see changing, so it is the one the header obeys.
    render(<Harness columns={[nameColumn, emailColumn]} columnVisibility={{email: false}} />);

    expect(screen.getByRole('columnheader', {name: 'Name'})).toBeInTheDocument();
    expect(screen.queryByRole('columnheader', {name: 'Email'})).not.toBeInTheDocument();
  });
});

describe('TableHeader, grouped columns', () => {
  it('leaves the placeholder above an ungrouped column empty', () => {
    // TanStack pads the group row with a placeholder for every column that has no group.
    // Rendering the column's own header there would print "Name" twice.
    const columns: ColumnDef<DataTableFeatures, Item>[] = [
      nameColumn,
      {id: 'contact', header: 'Contact', columns: [emailColumn]},
    ];
    render(<Harness columns={columns} />);

    const [groupRow, leafRow] = screen.getAllByRole('row');

    expect(within(groupRow).getByRole('columnheader', {name: 'Contact'})).toBeInTheDocument();
    expect(within(groupRow).queryByText('Name')).not.toBeInTheDocument();
    expect(within(leafRow).getByRole('columnheader', {name: 'Name'})).toBeInTheDocument();
    expect(within(leafRow).getByRole('columnheader', {name: 'Email'})).toBeInTheDocument();
  });
});

describe('TableHeader, sort labels', () => {
  const roleColumns: DataTableColumnDef<TestRole>[] = [
    {id: 'name', accessorKey: 'name', header: 'Name', enableSorting: true},
  ];
  const roles = generateTestRoles(2);

  it('picks up a sort label translated after mount', () => {
    // Only the one label changes, which is what a lazily loaded locale bundle does.
    const table = (sortDesc: string) => (
      <DataTable columns={roleColumns} data={roles} initialSorting={[{id: 'name', desc: false}]} labels={{sortDesc}} />
    );
    const {rerender} = render(table('Sort Z to A'));
    expect(screen.getByRole('button', {name: 'Name, Sort Z to A'})).toBeInTheDocument();

    rerender(table('Trier de Z à A'));

    expect(screen.getByRole('button', {name: 'Name, Trier de Z à A'})).toBeInTheDocument();
    expect(screen.queryByRole('button', {name: 'Name, Sort Z to A'})).not.toBeInTheDocument();
  });

  it('names each sort button after its column, so two of them can be told apart', () => {
    const columns: DataTableColumnDef<TestRole>[] = [
      ...roleColumns,
      {id: 'roleType', accessorKey: 'roleType', header: () => 'Type', enableSorting: true},
    ];
    render(<DataTable columns={columns} data={roles} initialSorting={[{id: 'name', desc: true}]} />);

    expect(screen.getByRole('button', {name: 'Name, Clear sort'})).toBeInTheDocument();
    // A header that is not plain text has no name to read, so the column's id stands in.
    expect(screen.getByRole('button', {name: 'roleType, Sort ascending'})).toBeInTheDocument();
  });

  it('lets a translation put the column where its grammar wants it', () => {
    const sortBy = (column: string, action: string) => `${action}: ${column}`;
    render(<DataTable columns={roleColumns} data={roles} labels={{sortBy, sortAsc: 'Aufsteigend sortieren'}} />);

    expect(screen.getByRole('button', {name: 'Aufsteigend sortieren: Name'})).toBeInTheDocument();
  });

  it('names a row checkbox through the labels', () => {
    const selectRow = (id: string) => `Zeile ${id} auswählen`;
    render(<DataTable columns={roleColumns} data={roles} enableRowSelection labels={{selectRow}} />);

    expect(screen.getByRole('checkbox', {name: 'Zeile role-1 auswählen'})).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', {name: /Select row/})).not.toBeInTheDocument();
  });
});

describe('TableHeader, the select-all checkbox', () => {
  const roleColumns: DataTableColumnDef<TestRole>[] = [{id: 'name', accessorKey: 'name', header: 'Name'}];

  it('toggles the current page only when the table paginates on the client', async () => {
    const user = userEvent.setup();
    const onRowSelectionChange = vi.fn<(selection: Record<string, boolean>) => void>();
    const {unmount} = render(
      <DataTable
        columns={roleColumns}
        data={generateTestRoles(15)}
        pageSize={10}
        enableRowSelection
        onRowSelectionChange={onRowSelectionChange}
      />,
    );

    await user.click(screen.getByRole('checkbox', {name: 'Select all rows'}));

    // Two pages on the client: the header selects the ten on screen and reads as checked.
    expect(Object.keys(onRowSelectionChange.mock.lastCall?.[0] ?? {})).toHaveLength(10);
    expect(screen.getByRole('checkbox', {name: 'Select all rows'})).toBeChecked();
    unmount();

    onRowSelectionChange.mockClear();
    render(
      <DataTable
        columns={roleColumns}
        data={generateTestRoles(15)}
        totalRows={30}
        manualPagination
        pageSize={10}
        enableRowSelection
        onRowSelectionChange={onRowSelectionChange}
      />,
    );

    await user.click(screen.getByRole('checkbox', {name: 'Select all rows'}));

    // The server sent the page, so every row the table holds is on it.
    expect(Object.keys(onRowSelectionChange.mock.lastCall?.[0] ?? {})).toHaveLength(15);
    expect(screen.getByRole('checkbox', {name: 'Select all rows'})).toBeChecked();
  });
});
