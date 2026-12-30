import {screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

import {DataTable} from './DataTable';
import {DEFAULT_LABELS as L} from './i18n';
import {render} from './test/test-utils';
import type {DataTableColumnDef} from './types';

// A column that brings no `filterFn` or `sortFn` of its own gets one picked by TanStack
// from the values it holds. These pin what that automatic choice does today, so a move to
// an engine that only resolves registered functions shows up here and not in an app.

interface Item {
  readonly id: string;
  readonly name: string;
  readonly tag: string;
  readonly amount: number;
  readonly [key: string]: unknown;
}

function items(rows: ReadonlyArray<Partial<Item>>): Item[] {
  return rows.map((row, index) => ({id: `item-${index + 1}`, name: '', tag: '', amount: 0, ...row}));
}

const nameColumn: DataTableColumnDef<Item> = {id: 'name', accessorKey: 'name', header: 'Name'};
const tagColumn: DataTableColumnDef<Item> = {id: 'tag', accessorKey: 'tag', header: 'Tag'};
const amountColumn: DataTableColumnDef<Item> = {id: 'amount', accessorKey: 'amount', header: 'Amount'};

/** The text of one column's cells, in the order the rows are on screen. */
function column(index: number): string[] {
  const [, ...rows] = screen.getAllByRole('row');
  return rows.map((row) => within(row).getAllByRole('cell')[index]?.textContent ?? '');
}

describe('DataTable with no filter or sort function on a column', () => {
  it('filters a text column with no filterFn by case-insensitive substring', () => {
    render(
      <DataTable
        columns={[nameColumn]}
        data={items([{name: 'Alpha'}, {name: 'Beta'}, {name: 'alphabet'}])}
        initialFilters={[{id: 'name', value: 'alp'}]}
      />,
    );

    expect(column(0)).toEqual(['Alpha', 'alphabet']);
  });

  it('filters a number column with no filterFn by range', () => {
    render(
      <DataTable
        columns={[nameColumn, amountColumn]}
        data={items([
          {name: 'one', amount: 1},
          {name: 'five', amount: 5},
          {name: 'ten', amount: 10},
        ])}
        initialFilters={[{id: 'amount', value: [2, 9]}]}
      />,
    );

    expect(column(1)).toEqual(['5']);
  });

  // One number is what `filterConfig: {type: 'number'}` documents as "equals", and what a
  // link like `?amount=5` decodes to.
  describe('given one number for a number column', () => {
    const amounts = items([
      {name: 'one', amount: 1},
      {name: 'five', amount: 5},
      {name: 'fifteen', amount: 15},
    ]);
    const numberColumn: DataTableColumnDef<Item> = {...amountColumn, filterConfig: {type: 'number'}};

    it('keeps the rows equal to it', () => {
      render(
        <DataTable columns={[nameColumn, numberColumn]} data={amounts} initialFilters={[{id: 'amount', value: 5}]} />,
      );

      expect(column(1)).toEqual(['5']);
    });

    it('keeps the rows equal to it when it comes from the URL', () => {
      const url = {read: () => new URLSearchParams('amount=5'), write: vi.fn()};
      render(<DataTable columns={[nameColumn, numberColumn]} data={amounts} urlState={url} />);

      expect(column(1)).toEqual(['5']);
    });

    it('keeps the rows equal to it when a text control typed it', () => {
      // No `filterConfig`, so the control is a text box and the value is a string.
      render(
        <DataTable
          columns={[nameColumn, amountColumn]}
          data={amounts}
          initialFilters={[{id: 'amount', value: '15'}]}
        />,
      );

      expect(column(1)).toEqual(['15']);
    });
  });

  it('keeps a number range open at an end with no bound', () => {
    render(
      <DataTable
        columns={[nameColumn, amountColumn]}
        data={items([{amount: 1}, {amount: 5}, {amount: 10}])}
        initialFilters={[{id: 'amount', value: [5, null]}]}
      />,
    );

    expect(column(1)).toEqual(['5', '10']);
  });

  it('sorts a short mixed string column alphanumerically, sampling the first 10 rows', () => {
    // react-table 8 sampled `flatRows.slice(10)`, rows 11 onwards, so a short table sorted plainly.
    render(
      <DataTable
        columns={[nameColumn]}
        data={items([{name: 'item 10'}, {name: 'item 2'}, {name: 'item 1'}])}
        initialSorting={[{id: 'name', desc: false}]}
      />,
    );

    expect(column(0)).toEqual(['item 1', 'item 2', 'item 10']);
  });

  it('sorts a number column numerically', () => {
    render(
      <DataTable
        columns={[nameColumn, amountColumn]}
        data={items([
          {name: 'ten', amount: 10},
          {name: 'nine', amount: 9},
          {name: 'hundred', amount: 100},
        ])}
        initialSorting={[{id: 'amount', desc: false}]}
      />,
    );

    expect(column(1)).toEqual(['9', '10', '100']);
  });

  it('matches the global search across columns', async () => {
    const user = userEvent.setup();
    render(
      <DataTable
        columns={[nameColumn, tagColumn]}
        data={items([
          {name: 'One', tag: 'Alpha'},
          {name: 'Two', tag: 'Beta'},
          {name: 'Three', tag: 'Gamma'},
        ])}
      />,
    );

    await user.type(screen.getByRole('textbox', {name: L.globalSearch}), 'bet');

    await waitFor(() => expect(column(0)).toEqual(['Two']));
  });
});

describe('DataTable with the deprecated sortingFn on a column', () => {
  const shortMixed = items([{name: 'item 10'}, {name: 'item 2'}, {name: 'item 1'}]);

  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('sorts by it as sortFn', () => {
    render(
      <DataTable
        columns={[{...nameColumn, sortingFn: 'basic'}]}
        data={shortMixed}
        initialSorting={[{id: 'name', desc: false}]}
      />,
    );

    // Code-point order, not the alphanumeric order the automatic choice gives this column.
    expect(column(0)).toEqual(['item 1', 'item 10', 'item 2']);
  });

  it('sorts by sortFn when both are set', () => {
    render(
      <DataTable
        columns={[{...nameColumn, sortFn: 'alphanumeric', sortingFn: 'basic'}]}
        data={shortMixed}
        initialSorting={[{id: 'name', desc: false}]}
      />,
    );

    expect(column(0)).toEqual(['item 1', 'item 2', 'item 10']);
  });
});

describe('DataTable with a named aggregationFn on a grouped table', () => {
  it('gives each group row the sum of its rows', () => {
    render(
      <DataTable
        columns={[tagColumn, {...amountColumn, aggregationFn: 'sum'}]}
        data={items([
          {tag: 'a', amount: 1},
          {tag: 'a', amount: 2},
          {tag: 'b', amount: 5},
        ])}
        enableGrouping
        initialGrouping={['tag']}
      />,
    );

    expect(column(1)).toEqual(['3', '5']);
  });
});
