---
'@vt-labs/datatable': major
---

The table now runs on `@tanstack/react-table` 9 and requires it: upgrade your own copy to ^9.3.1 in the same change. With react-table 8 still installed, the types of the two majors do not match and the errors point at your columns, not at the version. The README's "Upgrading from 1.x" section has a before and after for each change below.

### Breaking changes

- The peer is `@tanstack/react-table` ^9.3.1, and react-table 9 needs Node 20 or later.
- The `table` from `useTableCore()`, `useDataTable()` and `FilterComponentProps` is a react-table 9 table, typed `ReactTable<DataTableFeatures, TData>`. Read state from `table.state` (there is no `getState()`), use `getStart*` and `getEnd*` in place of `getLeft*` and `getRight*`, and `getPrePaginatedRowModel()` in place of `getPrePaginationRowModel()`.
- Rows, columns, headers and cells keep their methods on a prototype. Call them on the object: `const {getValue} = row` and `{...column}` lose them, at runtime and with no type error.
- That `table` object now changes identity whenever an option or a slice of state changes. An effect or memo of yours that lists `table` as a dependency runs again on each of those changes.
- `Row`, `Column`, `Cell`, `CellContext` and `HeaderContext` in every callback are react-table 9 types, with the package's feature set as the first type argument. Import `DataTableFeatures` to type a renderer written outside the column array: `CellContext<DataTableFeatures, Order, string>`.
- Columns are now exact about their row type, so a filter renderer shared between tables must be generic: `renderFilter: <T extends RowData>(props: CustomFilterProps<T>) => ...`. One typed against plain `CustomFilterProps` no longer fits a typed column. `ColumnFilterConfig` takes the row type too.
- `CustomFilterProps`, `ColumnEditConfig`, `EditCellProps`, `CellEventHandlers`, `TableEventHandlers` and `UseInlineEditReturn` now require their row type to extend `RowData`.
- A string `filterFn` or `sortFn` must name one the package registers. Every name react-table 8 resolved is registered: `includesString`, `includesStringSensitive`, `equalsString`, `arrIncludes`, `arrIncludesSome`, `arrIncludesAll`, `equals`, `weakEquals` and `inNumberRange` for filters, plus react-table 9's `inDateRange`, and `alphanumeric`, `alphanumericCaseSensitive`, `text`, `textCaseSensitive`, `datetime`, `basic` and `'auto'` for sorting. Pass anything else as a function.
- A `ColumnMeta` module augmentation needs react-table 9's three type parameters: `interface ColumnMeta<TFeatures extends TableFeatures, TData extends RowData, TValue>`. The two-parameter version from react-table 8 no longer compiles.
- `VisibilityState` is now `ColumnVisibilityState` in react-table, for anyone importing it to type `initialColumnVisibility` or `onColumnVisibilityChange`. The shape is the same.
- A column with no `sortFn` now picks its sort from its first 10 rows. On 1.x a table of 10 rows or fewer always got the basic order, a react-table 8 bug, so `'item 10'` sorted before `'item 2'`. It now sorts alphanumerically, as longer tables already did. Set `sortFn: 'basic'` to keep the old order.
- On a phone, a tap on a card now opens the row whenever `onRowClick` is set: `cardTapAction` defaults to `'open'` in that case, and stays `'select'` without `onRowClick`. Selection moves to the card's checkbox and expansion to its chevron. Tables that already pass `cardTapAction` are unaffected; pass `'select'` to keep the 1.x behaviour.

### New

- For grouped tables, a column's `aggregationFn` and `aggregatedCell` are typed, and these aggregation names are registered so a string `aggregationFn` resolves: `sum`, `min`, `max`, `extent`, `mean`, `median`, `unique`, `uniqueCount`, `count`, `first` and `last`. A group row's cells still render through the column's `cell`. There is no grouping UI yet (roadmap item 11).

### Deprecations, removed in 3.0

- `initialColumnPinning` takes `{start, end}`, react-table 9's names. The 1.x `{left, right}` still works: `left` is read as `start` and `right` as `end`, with one console warning in development. The pinning in the context value and in the table's own state is `{start, end}` only.
- A column's `sortingFn` is now `sortFn`, react-table 9's name. `sortingFn` still works: it is read as `sortFn`, with one console warning per column in development. If a column sets both, `sortFn` wins.

### Saved preferences

Saved preferences from 1.0 and 1.1 carry over: pinned columns saved as `{left, right}` load as `{start, end}`, and the stored layout is rewritten in the 2.0 format on first load. Going back to 1.x afterwards keeps the order, sizes and visibility but drops the pins.
