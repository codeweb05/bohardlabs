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
