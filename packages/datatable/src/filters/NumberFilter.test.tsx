/**
 * Coverage for `NumberFilter`, previously 0%.
 *
 * This is the most stateful of the filters: two local strings, an
 * adjust-state-during-render sync, a debounce per mode, a blur flush, and a flush on
 * unmount. Each of those is a place where a partially typed number can be lost, so
 * they are pinned down individually.
 *
 * The columns declare an explicit `filterFn` because TanStack's `auto` fn resolves
 * to `inNumberRange` for a numeric column, and that fn auto-removes any filter value
 * that is not a tuple — which would silently swallow single-mode values in the test
 * harness for reasons unrelated to this component.
 *
 * The two blocks at the bottom guard bugs that have since been fixed in
 * NumberFilter; they are kept as regression tests.
 */
import type {ColumnDef, ColumnFiltersState} from '@tanstack/react-table';
import {useTable} from '@tanstack/react-table';
import {screen, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {useState} from 'react';
import {describe, expect, it} from 'vitest';

import type {DataTableFeatures} from '../core/features';
import {dataTableFeatures} from '../core/features';
import {render, CORE_ROW_MODEL_ONLY} from '../test/test-utils';
import {NumberFilter} from './NumberFilter';

interface Row {
  readonly amount: number;
}

const data: Row[] = [{amount: 5}, {amount: 50}];
const rangeColumns: ColumnDef<DataTableFeatures, Row>[] = [
  {id: 'amount', accessorKey: 'amount', filterFn: 'inNumberRange'},
];
const singleColumns: ColumnDef<DataTableFeatures, Row>[] = [{id: 'amount', accessorKey: 'amount', filterFn: 'equals'}];

/** Long enough that only an explicit flush (blur / unmount) can commit within a test. */
const NO_AUTO_COMMIT = 60_000;

/**
 * Short, but not zero. At 0 ms the debounce fires between simulated keystrokes and
 * the sync-during-render races the typing — a harness artifact, not a real defect
 * (a production-sized debounce does not drop characters).
 */
const FAST_DEBOUNCE = 20;

interface HarnessProps {
  readonly initial?: ColumnFiltersState;
  readonly placeholder?: string;
  readonly min?: number;
  readonly max?: number;
  readonly showRange?: boolean;
  readonly debounceMs?: number;
  readonly mounted?: boolean;
}

function Harness({
  initial = [],
  placeholder,
  min,
  max,
  showRange = true,
  debounceMs = FAST_DEBOUNCE,
  mounted = true,
}: Readonly<HarnessProps>) {
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>(initial);
  const table = useTable({
    features: dataTableFeatures,
    ...CORE_ROW_MODEL_ONLY,
    data,
    columns: showRange ? rangeColumns : singleColumns,
    state: {columnFilters},
    onColumnFiltersChange: setColumnFilters,
  });
  const column = table.getColumn('amount');

  return (
    <>
      <span data-testid="state">{JSON.stringify(columnFilters)}</span>
      {column && mounted ? (
        <NumberFilter
          column={column}
          placeholder={placeholder}
          min={min}
          max={max}
          showRange={showRange}
          debounceMs={debounceMs}
        />
      ) : null}
    </>
  );
}

function filterState(): ColumnFiltersState {
  return JSON.parse(screen.getByTestId('state').textContent ?? '[]') as ColumnFiltersState;
}

/**
 * Waits past the debounce so an assertion sees the committed result rather than the
 * still-pending local state. Needed by the NaN block below, where the defect only
 * appears once the debounce has run and synced back.
 */
function settleDebounce(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, FAST_DEBOUNCE * 6);
  });
}

const minInput = () => screen.getByPlaceholderText('From');
const maxInput = () => screen.getByPlaceholderText('To');

describe('NumberFilter — range mode', () => {
  it('commits both bounds as a tuple', async () => {
    render(<Harness />);

    await userEvent.type(minInput(), '10');
    await userEvent.type(maxInput(), '20');

    await waitFor(() => {
      expect(filterState()).toEqual([{id: 'amount', value: [10, 20]}]);
    });
  });

  it('leaves the absent bound null rather than dropping the filter', async () => {
    // `inNumberRange` reads the tuple positionally, so an open-ended range has to be
    // [10, null] — collapsing it to a bare 10 would silently become an equality match.
    render(<Harness />);

    await userEvent.type(minInput(), '10');

    await waitFor(() => {
      expect(filterState()).toEqual([{id: 'amount', value: [10, null]}]);
    });
  });

  it('removes the filter when both bounds are emptied', async () => {
    render(<Harness initial={[{id: 'amount', value: [10, 20]}]} />);

    await userEvent.clear(minInput());
    await userEvent.clear(maxInput());

    await waitFor(() => {
      expect(filterState()).toEqual([]);
    });
  });

  it('restores both inputs from an externally set filter value', () => {
    render(<Harness initial={[{id: 'amount', value: [10, 20]}]} />);

    expect(minInput()).toHaveValue('10');
    expect(maxInput()).toHaveValue('20');
  });

  it('shows the clear button only once a bound is entered, and resets both', async () => {
    render(<Harness />);

    expect(screen.queryByRole('button')).not.toBeInTheDocument();

    await userEvent.type(minInput(), '10');
    await userEvent.type(maxInput(), '20');
    await userEvent.click(screen.getByRole('button'));

    expect(minInput()).toHaveValue('');
    expect(maxInput()).toHaveValue('');
    await waitFor(() => {
      expect(filterState()).toEqual([]);
    });
  });

  it('rejects characters that are not part of a number', async () => {
    render(<Harness />);

    await userEvent.type(minInput(), '1a2');

    expect(minInput()).toHaveValue('12');
  });

  it('rejects the same characters in the upper bound', async () => {
    render(<Harness />);

    await userEvent.type(maxInput(), '9z9');

    expect(maxInput()).toHaveValue('99');
  });

  it('keeps a half-typed decimal in the box', async () => {
    // With type="number" the browser reports '' for "5.", which used to wipe the
    // input mid-typing. The text input plus partial-number regex is what prevents it.
    render(<Harness />);

    await userEvent.type(minInput(), '5.');

    expect(minInput()).toHaveValue('5.');
    await waitFor(() => {
      expect(filterState()).toEqual([{id: 'amount', value: [5, null]}]);
    });
  });

  it('rejects a leading minus when the configured minimum is zero', async () => {
    render(<Harness min={0} />);

    await userEvent.type(minInput(), '-5');

    expect(minInput()).toHaveValue('5');
  });

  it('commits on blur without waiting out the debounce', async () => {
    // Closing behaviour users rely on: tab out of the field and the list updates.
    render(<Harness debounceMs={NO_AUTO_COMMIT} />);

    await userEvent.type(minInput(), '10');
    expect(filterState()).toEqual([]);

    await userEvent.tab();

    await waitFor(() => {
      expect(filterState()).toEqual([{id: 'amount', value: [10, null]}]);
    });
  });

  it('flushes a pending value when the filter drawer unmounts it', async () => {
    // Closing the drawer must not throw away a number the user just typed.
    const {rerender} = render(<Harness debounceMs={NO_AUTO_COMMIT} />);

    await userEvent.type(minInput(), '10');
    rerender(<Harness debounceMs={NO_AUTO_COMMIT} mounted={false} />);

    await waitFor(() => {
      expect(filterState()).toEqual([{id: 'amount', value: [10, null]}]);
    });
  });
});

describe('NumberFilter — single mode', () => {
  it('renders one input with the translated placeholder', () => {
    render(<Harness showRange={false} />);

    expect(screen.getByPlaceholderText('Enter value')).toBeInTheDocument();
    expect(screen.queryByPlaceholderText('From')).not.toBeInTheDocument();
  });

  it('prefers an explicit placeholder', () => {
    render(<Harness showRange={false} placeholder="Exact amount" />);

    expect(screen.getByPlaceholderText('Exact amount')).toBeInTheDocument();
  });

  it('commits a plain number, not a tuple', async () => {
    render(<Harness showRange={false} />);

    await userEvent.type(screen.getByRole('textbox'), '42');

    await waitFor(() => {
      expect(filterState()).toEqual([{id: 'amount', value: 42}]);
    });
  });

  it('restores the input from an externally set number', () => {
    render(<Harness showRange={false} initial={[{id: 'amount', value: 42}]} />);

    expect(screen.getByRole('textbox')).toHaveValue('42');
  });

  it('clears the value and the filter from the clear button', async () => {
    render(<Harness showRange={false} initial={[{id: 'amount', value: 42}]} />);

    await userEvent.click(screen.getByRole('button'));

    expect(screen.getByRole('textbox')).toHaveValue('');
    await waitFor(() => {
      expect(filterState()).toEqual([]);
    });
  });

  it('removes the filter when the number is erased by hand', async () => {
    // Backspacing the value out is the same request as the clear button.
    render(<Harness showRange={false} initial={[{id: 'amount', value: 42}]} />);

    await userEvent.clear(screen.getByRole('textbox'));

    await waitFor(() => {
      expect(filterState()).toEqual([]);
    });
  });

  it('rejects characters that are not part of a number', async () => {
    render(<Harness showRange={false} />);

    await userEvent.type(screen.getByRole('textbox'), '4x2');

    expect(screen.getByRole('textbox')).toHaveValue('42');
  });

  it('stays in single mode even though the filter value is a number', () => {
    // `isRangeMode` is derived from the current filter value, so a number-shaped
    // value must not flip a showRange={false} filter back into two inputs.
    render(<Harness showRange={false} initial={[{id: 'amount', value: 42}]} />);

    expect(screen.getAllByRole('textbox')).toHaveLength(1);
  });
});

describe('NumberFilter, held to the configured limits', () => {
  it('filters by the limit when a bound is typed past it', async () => {
    render(<Harness min={1} max={7} />);

    await userEvent.type(minInput(), '0');
    await userEvent.type(maxInput(), '999');

    await waitFor(() => {
      expect(filterState()).toEqual([{id: 'amount', value: [1, 7]}]);
    });
  });

  it('shows the limit once the box is left, so it agrees with the filter', async () => {
    render(<Harness min={1} max={7} debounceMs={NO_AUTO_COMMIT} />);

    await userEvent.type(maxInput(), '999');
    await userEvent.type(minInput(), '0');
    await userEvent.tab();

    expect(minInput()).toHaveValue('1');
    expect(maxInput()).toHaveValue('7');
    expect(filterState()).toEqual([{id: 'amount', value: [1, 7]}]);
  });

  it('leaves a number inside the limits as it was typed', async () => {
    render(<Harness min={1} max={7} debounceMs={NO_AUTO_COMMIT} />);

    await userEvent.type(minInput(), '2.');
    await userEvent.tab();

    expect(minInput()).toHaveValue('2.');
    expect(filterState()).toEqual([{id: 'amount', value: [2, null]}]);
  });

  it('holds a single value to the limits too', async () => {
    render(<Harness showRange={false} max={7} debounceMs={NO_AUTO_COMMIT} />);

    await userEvent.type(screen.getByRole('textbox'), '999');
    await userEvent.tab();

    expect(screen.getByRole('textbox')).toHaveValue('7');
    expect(filterState()).toEqual([{id: 'amount', value: 7}]);
  });

  it('holds a single value to the limits when the debounce commits it', async () => {
    render(<Harness showRange={false} min={1} />);

    await userEvent.type(screen.getByRole('textbox'), '0');

    await waitFor(() => {
      expect(filterState()).toEqual([{id: 'amount', value: 1}]);
    });
  });
});

describe('NumberFilter, its labels', () => {
  it('labels the range inputs from the table labels, so they translate', () => {
    render(<Harness />);

    expect(screen.getByRole('textbox', {name: 'From'})).toHaveAttribute('placeholder', 'From');
    expect(screen.getByRole('textbox', {name: 'To'})).toHaveAttribute('placeholder', 'To');
  });
});

// ===========================================================================
// React Compiler memoizes these components, so a re-render with unchanged props takes
// the cache-hit path instead of rebuilding the element tree. Nothing else in this file
// reaches that path — every other test mounts once — and it is where a compiler bug or
// a prop mutated in place would surface, as a field that keeps painting a value the
// table has already moved on from.
// ===========================================================================
describe('NumberFilter — re-rendering', () => {
  it('keeps the same range boxes when re-rendered with unchanged props', () => {
    const initial = [{id: 'amount', value: [10, 20]}];
    render(<Harness initial={initial} />).rerender(<Harness initial={initial} />);

    expect(screen.getAllByRole('textbox')).toHaveLength(2);
  });
});

// ===========================================================================
// REGRESSION — filters/NumberFilter.tsx (now `toBound` / `toRangeValue`)
//
// The partial-number regex deliberately accepts an incomplete entry ("-", ".",
// "-."), but the debounce does not:
//
//   const minVal = localMin ? Number(localMin) : null;   // Number('-') === NaN
//   if (minVal !== null || maxVal !== null) setFilterValue([minVal, maxVal]);
//
// NaN is not null, so `[NaN, null]` is committed. The sync-back then runs
// `syncedField('-', NaN)`, `Number('-') === NaN` is false (NaN never equals itself),
// and the field is overwritten with `String(NaN)` — the user watches the box they
// are typing in turn into the literal text "NaN". The bad tuple is also handed to
// the row model and persisted, where `JSON.stringify` turns it into `[null, null]`.
//
// Failed when written; passes now that incomplete entries are treated as absent bounds
// (`Number.isFinite` guard before committing, and in `syncedField`).
// ===========================================================================
describe('Regression — an incomplete number must not be committed as NaN', () => {
  it('keeps a lone minus sign in the box instead of replacing it with "NaN"', async () => {
    render(<Harness />);

    await userEvent.type(minInput(), '-');
    await settleDebounce();

    expect(minInput()).toHaveValue('-');
  });

  it('lets the user finish typing a negative bound', async () => {
    render(<Harness />);

    await userEvent.type(minInput(), '-');
    await settleDebounce();
    await userEvent.type(minInput(), '5');
    await settleDebounce();

    expect(minInput()).toHaveValue('-5');
    expect(filterState()).toEqual([{id: 'amount', value: [-5, null]}]);
  });

  it('keeps a lone decimal point in the box', async () => {
    render(<Harness />);

    await userEvent.type(maxInput(), '.');
    await settleDebounce();

    expect(maxInput()).toHaveValue('.');
  });

  it('does not commit a filter for an incomplete entry', async () => {
    render(<Harness />);

    await userEvent.type(minInput(), '-');
    await settleDebounce();

    expect(filterState()).toEqual([]);
  });
});

// ===========================================================================
// REGRESSION — filters/NumberFilter.tsx (now `commitFilterValue`)
//
//   useEffect(() => flushFilter, [])
//
// The unmount flush runs unconditionally. When the user opens the filter drawer,
// touches nothing, and closes it, `flushFilter` still calls
// `setFilterValue(undefined)`. TanStack's auto-remove path returns a NEW
// columnFilters array even when there was nothing to remove, so
// `onColumnFiltersChange` fires, the DataTable emits new server state, and the list
// query refetches for a filter change that never happened.
//
// Failed when written; passes now that `commitFilterValue` skips the write when the
// pending value already matches the committed one.
// ===========================================================================
describe('Regression — unmount must not flush when nothing was typed', () => {
  it('does not touch the column filters when it unmounts untouched', () => {
    let changeCount = 0;

    function CountingHarness({mounted}: Readonly<{mounted: boolean}>) {
      const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
      const table = useTable({
        features: dataTableFeatures,
        ...CORE_ROW_MODEL_ONLY,
        data,
        columns: rangeColumns,
        state: {columnFilters},
        onColumnFiltersChange: (updater) => {
          changeCount += 1;
          setColumnFilters(updater);
        },
      });
      const column = table.getColumn('amount');
      return column && mounted ? <NumberFilter column={column} debounceMs={NO_AUTO_COMMIT} /> : null;
    }

    const {rerender} = render(<CountingHarness mounted />);
    rerender(<CountingHarness mounted={false} />);

    expect(changeCount).toBe(0);
  });
});

// ===========================================================================
// filters/NumberFilter.tsx:97-163 — the resync every other filter in this folder lacks
//
//   const filterValue = column.getFilterValue() as NumberFilterValue;
//   const filterValueKey = JSON.stringify(filterValue ?? null);
//   const [prevFilterValueKey, setPrevFilterValueKey] = useState(filterValueKey);
//   if (filterValueKey !== prevFilterValueKey) { ...resync every local input... }
//
// Its four siblings carried the same block and none of them ran it: `column` is a stable
// object, React Compiler cached the render against it, and `getFilterValue()` was never
// re-read (written up at length in BooleanFilter.test.tsx, with a regression test in
// each of the four). NumberFilter was the exception, these two tests always passed.
//
// So this pair was the working reference for the fix, and stays as a guard that whatever
// makes this component behave is not refactored away.
// ===========================================================================
describe('NumberFilter — an external change to the filter reaches the inputs', () => {
  /** Fully controlled: the value comes from outside, as it does after a reset. */
  function ControlledHarness({filters}: Readonly<{filters: ColumnFiltersState}>) {
    // The compiler skipped a component calling v8's `useReactTable`; it compiles one calling
    // `useTable`, and would then cache the filter against its unchanged column. A consumer
    // re-renders the filter, so this harness has to as well.
    'use no memo';
    const table = useTable({
      features: dataTableFeatures,
      ...CORE_ROW_MODEL_ONLY,
      data,
      columns: rangeColumns,
      state: {columnFilters: filters},
    });
    const column = table.getColumn('amount');
    return column ? <NumberFilter column={column} showRange debounceMs={NO_AUTO_COMMIT} /> : null;
  }

  it('follows the column when the range is set from elsewhere', () => {
    const {rerender} = render(<ControlledHarness filters={[]} />);

    rerender(<ControlledHarness filters={[{id: 'amount', value: [10, 20]}]} />);

    expect(minInput()).toHaveValue('10');
    expect(maxInput()).toHaveValue('20');
  });

  it('empties the bound an outside change leaves open', () => {
    const {rerender} = render(<ControlledHarness filters={[{id: 'amount', value: [10, 20]}]} />);

    rerender(<ControlledHarness filters={[{id: 'amount', value: [10, null]}]} />);

    expect(minInput()).toHaveValue('10');
    expect(maxInput()).toHaveValue('');
  });

  it('keeps a half-typed bound that already equals the one arriving', async () => {
    const {rerender} = render(<ControlledHarness filters={[]} />);
    await userEvent.type(minInput(), '10.');

    rerender(<ControlledHarness filters={[{id: 'amount', value: [10, 20]}]} />);

    expect(minInput()).toHaveValue('10.');
    expect(maxInput()).toHaveValue('20');
  });

  it('empties both bounds when the filter is cleared from elsewhere', () => {
    const {rerender} = render(<ControlledHarness filters={[{id: 'amount', value: [10, 20]}]} />);

    rerender(<ControlledHarness filters={[]} />);

    expect(minInput()).toHaveValue('');
    expect(maxInput()).toHaveValue('');
  });
});

describe('NumberFilter, an external change reaches the single input', () => {
  function ControlledSingle({filters}: Readonly<{filters: ColumnFiltersState}>) {
    'use no memo';
    const table = useTable({
      features: dataTableFeatures,
      ...CORE_ROW_MODEL_ONLY,
      data,
      columns: singleColumns,
      state: {columnFilters: filters},
    });
    const column = table.getColumn('amount');
    return column ? <NumberFilter column={column} showRange={false} debounceMs={NO_AUTO_COMMIT} /> : null;
  }

  it('follows the column when the value is replaced from elsewhere', () => {
    // A saved view or a "this month" preset sets the filter without touching the box.
    const {rerender} = render(<ControlledSingle filters={[{id: 'amount', value: 42}]} />);

    rerender(<ControlledSingle filters={[{id: 'amount', value: 7}]} />);

    expect(screen.getByRole('textbox')).toHaveValue('7');
  });

  it('keeps a half-typed number that already equals the one arriving', async () => {
    const {rerender} = render(<ControlledSingle filters={[{id: 'amount', value: 42}]} />);
    await userEvent.clear(screen.getByRole('textbox'));
    await userEvent.type(screen.getByRole('textbox'), '7.');

    rerender(<ControlledSingle filters={[{id: 'amount', value: 7}]} />);

    expect(screen.getByRole('textbox')).toHaveValue('7.');
  });

  it('empties the box when the filter is cleared from elsewhere', () => {
    const {rerender} = render(<ControlledSingle filters={[{id: 'amount', value: 42}]} />);

    rerender(<ControlledSingle filters={[]} />);

    expect(screen.getByRole('textbox')).toHaveValue('');
  });
});
