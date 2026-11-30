import {screen} from '@testing-library/react';
import {afterEach, describe, expect, it, vi} from 'vitest';

import {DataTable} from './DataTable';
import type {TestRole} from './test/test-utils';
import {generateTestRoles, render} from './test/test-utils';
import {DEFAULT_PAGE_SIZE, type DataTableColumnDef, type DataTableUrlState} from './types';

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

function memoryUrl(search: string) {
  let params = new URLSearchParams(search);
  const adapter = {
    read: vi.fn(() => new URLSearchParams(params)),
    write: vi.fn((next: URLSearchParams) => {
      params = new URLSearchParams(next);
    }),
  } satisfies DataTableUrlState;
  return {adapter, search: () => params.toString()};
}

afterEach(() => {
  localStorage.clear();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('DataTable urlState', () => {
  it("renders the URL's filter and page on mount", () => {
    const onServerStateChange = vi.fn();
    const url = memoryUrl('roleType=ADMIN&page=2&size=5');
    render(
      <DataTable
        columns={columns}
        data={rows}
        urlState={url.adapter}
        onServerStateChange={onServerStateChange}
        ariaLabel="Roles"
      />,
    );
    // Admins are every third role from Role 2; the second page of five starts at Role 17.
    expect(screen.getByText('Role 17')).toBeInTheDocument();
    expect(screen.queryByText('Role 2')).not.toBeInTheDocument();
    expect(onServerStateChange).toHaveBeenCalledTimes(1);
    expect(onServerStateChange).toHaveBeenCalledWith({
      pagination: {pageIndex: 1, pageSize: 5},
      sorting: [],
      columnFilters: [{id: 'roleType', value: 'ADMIN'}],
      globalFilter: '',
    });
    expect(url.search()).toBe('roleType=ADMIN&page=2&size=5');
  });

  it('behaves exactly as before when urlState is not passed', () => {
    const onServerStateChange = vi.fn();
    render(<DataTable columns={columns} data={rows} onServerStateChange={onServerStateChange} ariaLabel="Roles" />);
    expect(screen.getByText('Role 1')).toBeInTheDocument();
    expect(onServerStateChange).toHaveBeenCalledTimes(1);
    expect(onServerStateChange).toHaveBeenCalledWith({
      pagination: {pageIndex: 0, pageSize: DEFAULT_PAGE_SIZE},
      sorting: [],
      columnFilters: [],
      globalFilter: '',
    });
  });

  it('warns once in development about a filterable column named like a reserved key', () => {
    vi.stubEnv('NODE_ENV', 'development');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const withReserved: DataTableColumnDef<TestRole>[] = [
      ...columns,
      {id: 'page', accessorKey: 'description', header: 'Page', filterConfig: {type: 'text'}},
    ];
    const {rerender} = render(
      <DataTable columns={withReserved} data={rows} urlState={memoryUrl('').adapter} ariaLabel="Roles" />,
    );
    rerender(
      <DataTable columns={withReserved} data={rows.slice(1)} urlState={memoryUrl('').adapter} ariaLabel="Roles" />,
    );
    expect(warn.mock.calls).toEqual([
      [
        '[DataTable] The column "page" has the id of a URL key the table reserves (q, sort, page, size), so its filter stays out of the URL.',
      ],
    ]);
  });
});
