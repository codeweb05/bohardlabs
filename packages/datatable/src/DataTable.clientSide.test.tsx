import {screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {useState} from 'react';
import {afterEach, describe, expect, it, vi} from 'vitest';

import {DataTable} from './DataTable';
import {DEFAULT_LABELS as L} from './i18n';
import {getTableStateStorageKey} from './storage/storageKey';
import {render} from './test/test-utils';
import type {DataTableColumnDef} from './types';

interface Fruit {
  readonly id: string;
  readonly name: string;
  readonly colour: string;
  readonly [key: string]: unknown;
}

const NAMES = ['Cherry', 'Apple', 'Banana', 'Elderberry', 'Damson'];

function fruits(count: number): Fruit[] {
  return Array.from({length: count}, (_unused, index) => ({
    id: `fruit-${index + 1}`,
    name: index < NAMES.length ? (NAMES[index] ?? '') : `Fruit ${index + 1}`,
    colour: index % 2 === 0 ? 'red' : 'green',
  }));
}

const columns: DataTableColumnDef<Fruit>[] = [
  {id: 'name', accessorKey: 'name', header: 'Name'},
  {id: 'colour', accessorKey: 'colour', header: 'Colour'},
];

/** The first cell of every body row, in the order the rows are on screen. */
function names(): string[] {
  const [, ...rows] = screen.getAllByRole('row');
  return rows.map((row) => within(row).getAllByRole('cell')[0]?.textContent ?? '');
}

describe('DataTable holding the whole dataset', () => {
  describe('sorting', () => {
    it('puts the rows in order when a header is clicked, and back when the sort is cleared', async () => {
      const user = userEvent.setup();
      render(<DataTable columns={columns} data={fruits(5)} />);
      expect(names()).toEqual(['Cherry', 'Apple', 'Banana', 'Elderberry', 'Damson']);

      await user.click(screen.getByText('Name'));
      expect(names()).toEqual(['Apple', 'Banana', 'Cherry', 'Damson', 'Elderberry']);

      await user.click(screen.getByText('Name'));
      expect(names()).toEqual(['Elderberry', 'Damson', 'Cherry', 'Banana', 'Apple']);

      await user.click(screen.getByText('Name'));
      expect(names()).toEqual(['Cherry', 'Apple', 'Banana', 'Elderberry', 'Damson']);
    });

    it('sorts across pages, not within the page on screen', async () => {
      const user = userEvent.setup();
      render(<DataTable columns={columns} data={fruits(12)} pageSize={5} pageSizeOptions={[5, 10]} />);

      await user.click(screen.getByText('Name'));
      await user.click(screen.getByText('Name'));
      // Descending over all twelve: the generated "Fruit N" names sort above the real ones.
      expect(names()).toEqual(['Fruit 12', 'Fruit 11', 'Fruit 10', 'Fruit 9', 'Fruit 8']);
    });
  });

  describe('search', () => {
    it('narrows the rows and the pager together', async () => {
      const user = userEvent.setup();
      render(<DataTable columns={columns} data={fruits(25)} pageSize={10} />);
      expect(screen.getByText(L.totalRows(25))).toBeInTheDocument();
      expect(screen.getByText(L.pageOf(1, 3))).toBeInTheDocument();

      await user.type(screen.getByRole('textbox', {name: L.globalSearch}), 'Fruit 1');

      // "Fruit 1x" is ten rows of twenty-five: 10 to 19.
      expect(await screen.findByText(L.totalRows(10))).toBeInTheDocument();
      expect(names()).toHaveLength(10);
      expect(screen.getByText(L.pageOf(1, 1))).toBeInTheDocument();
      expect(screen.getByText(L.rowsDisplayed(1, 10, 10))).toBeInTheDocument();
      expect(screen.getByRole('button', {name: L.nextPage})).toBeDisabled();
    });

    it('still filters when column filters are switched off', async () => {
      const user = userEvent.setup();
      render(<DataTable columns={columns} data={fruits(5)} enableFiltering={false} />);

      await user.type(screen.getByRole('textbox', {name: L.globalSearch}), 'an');

      await waitFor(() => expect(names()).toEqual(['Banana']));
    });

    it('reports the search to the server when column filters are switched off', async () => {
      const user = userEvent.setup();
      const onServerStateChange = vi.fn();
      render(
        <DataTable
          columns={columns}
          data={fruits(5)}
          enableFiltering={false}
          manualFiltering
          onServerStateChange={onServerStateChange}
        />,
      );

      await user.type(screen.getByRole('textbox', {name: L.globalSearch}), 'an');

      await waitFor(() =>
        expect(onServerStateChange).toHaveBeenLastCalledWith(expect.objectContaining({globalFilter: 'an'})),
      );
    });
  });

  describe('a search with the search box off', () => {
    it('leaves the search unapplied and draws no chip for it', () => {
      render(
        <DataTable
          columns={columns}
          data={fruits(5)}
          enableGlobalFilter={false}
          initialGlobalFilter="Apple"
          enableFilterChips
        />,
      );

      expect(names()).toHaveLength(5);
      expect(screen.queryByText(L.filterSearch('Apple'))).not.toBeInTheDocument();
    });

    it('does not count it as an active filter in the toolbar', () => {
      render(<DataTable columns={columns} data={fruits(5)} enableGlobalFilter={false} initialGlobalFilter="Apple" />);

      expect(screen.queryByText(L.activeFilters(1))).not.toBeInTheDocument();
    });

    it('applies the search again when the box comes back', () => {
      const view = render(
        <DataTable columns={columns} data={fruits(5)} enableGlobalFilter={false} initialGlobalFilter="Apple" />,
      );
      view.rerender(<DataTable columns={columns} data={fruits(5)} enableGlobalFilter initialGlobalFilter="Apple" />);

      expect(names()).toEqual(['Apple']);
    });

    it('keeps the chip when the server does the filtering, since the request still carries the search', () => {
      render(
        <DataTable
          columns={columns}
          data={fruits(5)}
          manualFiltering
          enableGlobalFilter={false}
          initialGlobalFilter="Apple"
          enableFilterChips
        />,
      );

      expect(screen.getByText(L.filterSearch('Apple'))).toBeInTheDocument();
    });
  });

  describe('the filter panel for a column with no accessor', () => {
    const summary: DataTableColumnDef<Fruit> = {
      id: 'summary',
      header: 'Summary',
      cell: ({row}) => `${row.original.colour} ${row.original.name}`,
    };

    async function openPanel(column: DataTableColumnDef<Fruit>, manualFiltering = false): Promise<HTMLElement> {
      const user = userEvent.setup();
      render(<DataTable columns={[...columns, column]} data={fruits(5)} manualFiltering={manualFiltering} />);
      await user.click(screen.getByRole('button', {name: L.filters}));
      return screen.findByRole('presentation');
    }

    it('offers no control, since there is no value to match', async () => {
      const panel = await openPanel(summary);

      expect(within(panel).getByText('Colour')).toBeInTheDocument();
      expect(within(panel).queryByText('Summary')).not.toBeInTheDocument();
    });

    it('offers no control for a dropdown either', async () => {
      const panel = await openPanel({
        ...summary,
        filterConfig: {type: 'select', options: [{label: 'Red', value: 'red'}]},
      });

      expect(within(panel).queryByText('Summary')).not.toBeInTheDocument();
    });

    it('offers the control when the column brings its own filterFn', async () => {
      const panel = await openPanel({
        ...summary,
        filterFn: (row, _columnId, value) => row.original.colour === value,
      });

      expect(within(panel).getByText('Summary')).toBeInTheDocument();
    });

    it('offers the control when the server does the filtering', async () => {
      const panel = await openPanel(summary, true);

      expect(within(panel).getByText('Summary')).toBeInTheDocument();
    });
  });

  describe('reporting state', () => {
    it('reports a search once', async () => {
      const user = userEvent.setup();
      const onServerStateChange = vi.fn();
      render(<DataTable columns={columns} data={fruits(25)} pageSize={10} onServerStateChange={onServerStateChange} />);
      onServerStateChange.mockClear();

      await user.type(screen.getByRole('textbox', {name: L.globalSearch}), 'F');
      expect(await screen.findByText(L.totalRows(20))).toBeInTheDocument();

      expect(onServerStateChange).toHaveBeenCalledTimes(1);
    });

    it('stays on its page when the order changes', async () => {
      const user = userEvent.setup();
      render(<DataTable columns={columns} data={fruits(25)} pageSize={10} />);
      await user.click(screen.getByRole('button', {name: L.nextPage}));
      expect(screen.getByText(L.pageOf(2, 3))).toBeInTheDocument();

      await user.click(screen.getByText('Name'));

      // Five named fruits, then Fruit 6 to Fruit 10, fill the first page of the sorted list.
      await waitFor(() => expect(names()[0]).toBe('Fruit 11'));
      expect(screen.getByText(L.pageOf(2, 3))).toBeInTheDocument();
    });
  });

  describe('the pager', () => {
    function Growing() {
      const [count, setCount] = useState(5);
      return (
        <>
          <button onClick={() => setCount(25)}>grow</button>
          <DataTable columns={columns} data={fruits(count)} pageSize={10} />
        </>
      );
    }

    it('follows the data when rows arrive', async () => {
      const user = userEvent.setup();
      render(<Growing />);
      expect(screen.getByText(L.pageOf(1, 1))).toBeInTheDocument();

      await user.click(screen.getByRole('button', {name: 'grow'}));

      expect(screen.getByText(L.totalRows(25))).toBeInTheDocument();
      expect(screen.getByText(L.pageOf(1, 3))).toBeInTheDocument();
      expect(screen.getByRole('button', {name: L.nextPage})).toBeEnabled();
    });

    function Shrinking() {
      const [count, setCount] = useState(25);
      return (
        <>
          <button onClick={() => setCount(15)}>shrink</button>
          <DataTable columns={columns} data={fruits(count)} pageSize={10} />
        </>
      );
    }

    it('moves to the last page when the rows under its page go away', async () => {
      const user = userEvent.setup();
      render(<Shrinking />);
      await user.click(screen.getByRole('button', {name: L.nextPage}));
      await user.click(screen.getByRole('button', {name: L.nextPage}));
      expect(screen.getByText(L.pageOf(3, 3))).toBeInTheDocument();

      await user.click(screen.getByRole('button', {name: 'shrink'}));

      expect(await screen.findByText(L.pageOf(2, 2))).toBeInTheDocument();
      expect(names()).toHaveLength(5);
    });

    it('stays on its page when the same rows arrive again', async () => {
      const user = userEvent.setup();
      const view = render(<DataTable columns={columns} data={fruits(25)} pageSize={10} />);
      await user.click(screen.getByRole('button', {name: L.nextPage}));

      // A refetch hands back a new array holding the same rows.
      view.rerender(<DataTable columns={columns} data={fruits(25)} pageSize={10} />);

      expect(screen.getByText(L.pageOf(2, 3))).toBeInTheDocument();
    });

    it('shows the page size it was given even when the options leave it out', () => {
      render(<DataTable columns={columns} data={fruits(25)} pageSize={15} pageSizeOptions={[10, 20]} />);

      expect(screen.getByRole('combobox', {name: L.rowsPerPage})).toHaveTextContent('15');
    });
  });
});

describe('DataTable fed one page at a time', () => {
  it('keeps the pager when a page comes back empty, so there is a way back', () => {
    render(
      <DataTable
        columns={columns}
        data={[]}
        totalRows={40}
        manualPagination
        tableId="clientSide-empty-page"
        pageSize={10}
      />,
    );

    expect(screen.getByText(L.noData)).toBeInTheDocument();
    expect(screen.getByRole('button', {name: L.nextPage})).toBeInTheDocument();
  });

  it('has no pager for a table with nothing in it', () => {
    render(<DataTable columns={columns} data={[]} totalRows={0} manualPagination />);

    expect(screen.queryByRole('button', {name: L.nextPage})).not.toBeInTheDocument();
  });

  it('moves a stored page past the new total back to the last page', async () => {
    const tableId = 'empty-page-past-total';
    localStorage.setItem(getTableStateStorageKey(tableId), JSON.stringify({pageIndex: 4, pageSize: 10}));

    render(<DataTable columns={columns} data={[]} totalRows={12} manualPagination tableId={tableId} pageSize={10} />);

    expect(await screen.findByText(L.pageOf(2, 2))).toBeInTheDocument();
    expect(screen.getByText(L.rowsDisplayed(0, 0, 12))).toBeInTheDocument();
  });

  it('keeps a stored page while the total is still zero', async () => {
    // `totalRows={data?.meta?.total ?? 0}` is zero until the first response arrives, so a
    // zero cannot be read as "there is no page five".
    const tableId = 'stored-page-before-first-response';
    localStorage.setItem(getTableStateStorageKey(tableId), JSON.stringify({pageIndex: 4, pageSize: 10}));
    const onServerStateChange = vi.fn();
    const props = {columns, manualPagination: true, tableId, pageSize: 10, onServerStateChange};

    const view = render(<DataTable {...props} data={[]} totalRows={0} />);
    await waitFor(() => expect(onServerStateChange).toHaveBeenCalled());
    view.rerender(<DataTable {...props} data={fruits(10)} totalRows={100} />);

    expect(await screen.findByText(L.pageOf(5, 10))).toBeInTheDocument();
    expect(onServerStateChange).not.toHaveBeenCalledWith(
      expect.objectContaining({pagination: {pageIndex: 0, pageSize: 10}}),
    );
  });
});

describe('onSelectionChange', () => {
  it('reports a selection that changes rows without changing size', async () => {
    const user = userEvent.setup();
    const onSelectionChange = vi.fn();
    render(
      <DataTable
        columns={columns}
        data={fruits(3)}
        enableRowSelection
        enableMultiRowSelection={false}
        onSelectionChange={onSelectionChange}
      />,
    );
    const [, first, second] = screen.getAllByRole('checkbox');
    if (!first || !second) throw new Error('Expected a checkbox per row');

    await user.click(first);
    expect(onSelectionChange).toHaveBeenLastCalledWith([expect.objectContaining({name: 'Cherry'})]);

    await user.click(second);
    expect(onSelectionChange).toHaveBeenLastCalledWith([expect.objectContaining({name: 'Apple'})]);
  });

  it('reports a selected row whose id is an empty string', async () => {
    const user = userEvent.setup();
    const onSelectionChange = vi.fn();
    const row: Fruit = {id: '', name: 'Nameless', colour: 'green'};
    render(<DataTable columns={columns} data={[row]} enableRowSelection onSelectionChange={onSelectionChange} />);

    const [, checkbox] = screen.getAllByRole('checkbox');
    if (!checkbox) throw new Error('Expected a checkbox for the row');
    await user.click(checkbox);

    expect(onSelectionChange).toHaveBeenLastCalledWith([row]);
  });
});

describe('DataTable as cards on a phone', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function onAPhone() {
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

  /** The title of every card, in the order the cards are on screen. */
  function cards(): string[] {
    return screen.getAllByRole('listitem').map((card) => within(card).getByRole('heading').textContent);
  }

  it('shows the next page of cards', async () => {
    onAPhone();
    const user = userEvent.setup();
    render(<DataTable columns={columns} data={fruits(12)} pageSize={5} pageSizeOptions={[5, 10]} />);
    expect(cards()).toEqual(['Cherry', 'Apple', 'Banana', 'Elderberry', 'Damson']);

    await user.click(screen.getByRole('button', {name: L.nextPage}));

    expect(cards()).toEqual(['Fruit 6', 'Fruit 7', 'Fruit 8', 'Fruit 9', 'Fruit 10']);
  });

  it('narrows the cards to a search', async () => {
    onAPhone();
    const user = userEvent.setup();
    render(<DataTable columns={columns} data={fruits(5)} />);

    await user.type(screen.getByRole('textbox', {name: L.globalSearch}), 'an');

    await waitFor(() => expect(cards()).toEqual(['Banana']));
  });

  it('shows new rows when the data is replaced', () => {
    onAPhone();
    const view = render(<DataTable columns={columns} data={fruits(2)} />);
    expect(cards()).toEqual(['Cherry', 'Apple']);

    view.rerender(<DataTable columns={columns} data={fruits(3)} />);

    expect(cards()).toEqual(['Cherry', 'Apple', 'Banana']);
  });

  it('applies the initial sort', () => {
    onAPhone();
    render(<DataTable columns={columns} data={fruits(5)} initialSorting={[{id: 'name', desc: false}]} />);

    expect(cards()).toEqual(['Apple', 'Banana', 'Cherry', 'Damson', 'Elderberry']);
  });
});
