# 0012. Datatable 2.0 on react-table 9: what the public surface keeps

**Status:** decided, 2026-11-27.

## Context

`@vt-labs/datatable` 2.0 moves from `@tanstack/react-table` 8 to 9
([plan](../superpowers/plans/done/2026-11-27-datatable-react-table-9.md)). Three changes in
react-table 9 reach the package's published contract, and each one forced a choice the plan
could not make on its own.

- Every react-table type now takes a feature set as its first type argument. A consumer who
  writes a renderer outside the column array has to name it.
- Column pinning moves from `{left, right}` to `{start, end}`. `initialColumnPinning` is a
  prop consumers already pass in the old shape.
- A string `filterFn` or `sortFn` resolves only against the functions the table registers.
  React-table 8 resolved its built-in names on its own, so a 1.x column could name any of
  them.

## Decision

**D1. `DataTableFeatures` is exported, type-only.** Without it a consumer cannot spell
`CellContext<DataTableFeatures, Order, string>`. The name is now part of the contract, and
changing what it holds is judged like any other type change.

**D2. `{left, right}` stays accepted in `initialColumnPinning` until 3.0.** `left` is read as
`start` and `right` as `end`, the prop's type carries the old shape as a `@deprecated` union
member, and development builds warn once. The context value and the table's own state are
`{start, end}` only. A column's `sortingFn`, react-table 8's name for `sortFn`, is kept the
same way: read as `sortFn` until 3.0, with one warning per column, and `sortFn` wins when a
column sets both.

**D3. The filter and sort registry is fixed.** 2.0 registers every name react-table 8 resolved
(nine filters, six sorts), plus react-table 9's `inDateRange`, so any string a 1.x column can
write keeps working. Aggregation is registered the same way, with react-table 9's eleven
built-in names, so a grouped table's string `aggregationFn` resolves. Custom logic is
passed to the column as a function. Letting consumers register their own names is a later
minor, if someone asks for it.

## What follows

- The 2.0 changeset lists the pinning shape and `sortingFn` as deprecations, not breaking
  changes, and 3.0 removes both.
- `features.test.ts` asserts the full list of registered names, so dropping one fails a test
  instead of a consumer's sort.
- Opening the registry would add a prop or an option to the public surface, so it needs its
  own entry here when it comes up.
