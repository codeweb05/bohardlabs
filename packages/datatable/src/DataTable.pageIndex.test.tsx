import {screen, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {useState} from 'react';
import {afterEach, describe, expect, it, vi} from 'vitest';

import {DataTable} from './DataTable';
import type {TestRole} from './test/test-utils';
import {generateTestRoles, render} from './test/test-utils';
import type {DataTableColumnDef, ServerTableState} from './types';

const columns: DataTableColumnDef<TestRole>[] = [{id: 'name', accessorKey: 'name', header: 'Name'}];

/** Ten rows of 95, as a server would hand back one page of them. */
const PAGE = generateTestRoles(10);

afterEach(() => {
  localStorage.clear();
});

interface HostProps {
  readonly onPage?: (pageIndex: number) => void;
  readonly onServerStateChange?: (state: ServerTableState) => void;
}

/** A page holding the page number beside a filter of its own, outside the table. */
function Host({onPage, onServerStateChange}: Readonly<HostProps>) {
  const [page, setPage] = useState(2);
  const [type, setType] = useState('all');
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setType(type === 'all' ? 'admin' : 'all');
          setPage(0);
        }}
      >
        Toggle type
      </button>
      <output aria-label="Host page">{`${type}:${page}`}</output>
      <DataTable
        columns={columns}
        data={PAGE}
        totalRows={95}
        manualPagination
        pageSize={10}
        pageIndex={page}
        onPageIndexChange={(next) => {
          onPage?.(next);
          setPage(next);
        }}
        onServerStateChange={onServerStateChange}
      />
    </>
  );
}

describe('DataTable pageIndex', () => {
  it('starts on the page the host holds', () => {
    render(<Host />);
    expect(screen.getByText('21-30 of 95')).toBeInTheDocument();
  });

  it('reports a pager move and follows the page the host writes back', async () => {
    const user = userEvent.setup();
    const onPage = vi.fn<(pageIndex: number) => void>();
    render(<Host onPage={onPage} />);

    await user.click(screen.getByRole('button', {name: 'Next page'}));

    expect(onPage).toHaveBeenCalledWith(3);
    expect(screen.getByText('31-40 of 95')).toBeInTheDocument();
    expect(screen.getByLabelText('Host page')).toHaveTextContent('all:3');
  });

  it('goes back to the first page when the host resets it, in one emit, without reporting it back', async () => {
    const user = userEvent.setup();
    const onPage = vi.fn<(pageIndex: number) => void>();
    const onServerStateChange = vi.fn<(state: ServerTableState) => void>();
    render(<Host onPage={onPage} onServerStateChange={onServerStateChange} />);
    await waitFor(() => expect(onServerStateChange).toHaveBeenCalled());
    onServerStateChange.mockClear();

    await user.click(screen.getByRole('button', {name: 'Toggle type'}));

    expect(screen.getByText('1-10 of 95')).toBeInTheDocument();
    expect(onPage).not.toHaveBeenCalled();
    expect(onServerStateChange.mock.calls.map(([state]) => state.pagination.pageIndex)).toEqual([0]);
  });

  it('reports the first page when its own search sends it there', async () => {
    const user = userEvent.setup();
    const onPageIndexChange = vi.fn<(pageIndex: number) => void>();
    render(
      <DataTable
        columns={columns}
        data={PAGE}
        totalRows={95}
        manualPagination
        manualFiltering
        pageSize={10}
        pageIndex={4}
        onPageIndexChange={onPageIndexChange}
      />,
    );

    await user.type(screen.getByRole('textbox', {name: /search/i}), 'x');

    await waitFor(() => expect(onPageIndexChange).toHaveBeenCalledWith(0));
  });

  it('ignores a page index that is not a whole number of zero or more', () => {
    const {rerender} = render(
      <DataTable columns={columns} data={PAGE} totalRows={95} manualPagination pageSize={10} pageIndex={-1} />,
    );
    expect(screen.getByText('1-10 of 95')).toBeInTheDocument();

    rerender(<DataTable columns={columns} data={PAGE} totalRows={95} manualPagination pageSize={10} pageIndex={1.5} />);
    expect(screen.getByText('1-10 of 95')).toBeInTheDocument();
  });

  it('reports moves without holding the page when only onPageIndexChange is given', async () => {
    const user = userEvent.setup();
    const onPageIndexChange = vi.fn<(pageIndex: number) => void>();
    render(
      <DataTable
        columns={columns}
        data={PAGE}
        totalRows={95}
        manualPagination
        pageSize={10}
        onPageIndexChange={onPageIndexChange}
      />,
    );

    await user.click(screen.getByRole('button', {name: 'Next page'}));

    expect(onPageIndexChange).toHaveBeenCalledWith(1);
    expect(screen.getByText('11-20 of 95')).toBeInTheDocument();
  });
});
