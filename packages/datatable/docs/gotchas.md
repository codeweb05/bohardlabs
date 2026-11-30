# Gotchas

What goes wrong when this package is wired into an app, roughly in the order it bites. The
JSDoc in the shipped `.d.ts` files is authoritative; this page explains what the types cannot.

## Peers

The package has no `dependencies`. Everything is a peer, so your app's copy is the only copy.

| Peer                                   | Range              | Required                                   |
| -------------------------------------- | ------------------ | ------------------------------------------ |
| `react`, `react-dom`                   | ^19.0.0            | yes                                        |
| `@mui/material`, `@mui/icons-material` | ^7.0.0 \|\| ^9.0.0 | yes                                        |
| `@emotion/react`, `@emotion/styled`    | ^11.14.0           | yes                                        |
| `@tanstack/react-table`                | ^9.3.1             | yes                                        |
| `@mui/x-date-pickers`                  | ^8.0.0 \|\| ^9.0.0 | yes, in practice                           |
| `dayjs`                                | ^1.11.0            | yes, in practice                           |
| `@tanstack/react-query`                | ^5.0.0             | optional: only `@vt-labs/datatable/server` |
| `write-excel-file`                     | ^4.0.0             | optional: only `xlsx` export               |

- **The date pickers are not optional.** The filter panel imports the date filter at the top
  level, so the bundler needs `@mui/x-date-pickers` and `dayjs` even when no column has a date
  filter.
- **`write-excel-file` is loaded at click time** through `await import()`. Without it,
  `exportFormats={['xlsx']}` still lists the item and the export fails when clicked.
- **React Query stays out** unless you import from `@vt-labs/datatable/server`. The main entry
  never touches it.
- **react-table 8 and 9 do not mix.** With 8 still installed, the type errors point at your
  columns, not at the version. Upgrade your own copy to ^9.3.1.
- **ESM only.** No CommonJS build. react-table 9 needs Node 20 or later.

## Providers

The table brings no provider of its own. The host supplies:

- MUI's `ThemeProvider` (and usually `CssBaseline`).
- A `LocalizationProvider` with `AdapterDayjs` from `@mui/x-date-pickers`, for date filters.
  Without it, MUI's date picker throws for a missing localization context.
- A `QueryClientProvider`, only for `useServerSidePagination`.

No CSS import, no `<DataTableProvider>`, no global registry.

## Server mode

- **Turn on all three flags.** `manualPagination`, `manualSorting` and `manualFiltering`, plus
  `totalRows` and `onServerStateChange`. With `manualPagination` off while feeding one page, the
  table pages that page and shows "1 to 10 of 10" over a set of thousands.
- **Do not control the state back in.** The table owns pagination, sorting, filters and search.
  There is no `sorting` or `pagination` prop to feed back. Build the query from what
  `onServerStateChange` reports.
- **It fires on mount.** Once with the resolved state (persisted, else defaults), then on every
  change. Gate the query until that first emit, or seed it with `useTableServerState`, or the
  first fetch can go out at the default page size and be thrown away.
- **Give the hook and the table the same defaults.** `useTableServerState`'s options are read
  once and only seed the first request; the table's mount emit then reports the table's own
  `pageSize`, `initialSorting` and so on.
- **`ServerSideParams.page` is 1-indexed.** `ServerTableState.pagination.pageIndex` is 0-indexed.
- **One page tells you nothing about the rest.** Select all, grouping, export and footer
  totals all work on the rows the table holds. Pass `exportRows` for a full export and
  `aggregates` for server totals.
- **`useServerSidePagination` without `columns`** sends a `select` filter as `contains`, since
  it cannot tell a dropdown value from typed text. Pass the table's columns.

## Persistence and SSR

- **`tableId` is a `localStorage` key** (`dataTableState_<tableId>`). Two tables with the same
  id share their state. A detail-page sub-list needs its own id.
- **Stored state outlives a sign-out.** The state entry, the open tabs and the built-in
  store's views stay in `localStorage`, search text included. On a shared browser, call
  `clearTableStorage(tableId)` for each table when a different user signs in, after the tables
  have unmounted: a mounted table writes its entry again when it unmounts.
- **Changing a column `id` orphans its stored state.** The id keys widths, visibility, filters
  and the reported sort field.
- **Only user changes are stored** for the column layout, so a new default in your column defs
  reaches users who never touched that setting.
- **SSR is not tested.** The table reads `localStorage` and uses MUI's `useMediaQuery` to pick
  the card view, so treat it as a client component (in the Next.js App Router, render it from a
  file marked `'use client'`). `getInitialServerState` wraps its storage read in `try`/`catch`
  and falls back to the defaults it was given.

## Saved views

- **A view holds filters, search, sort, page size and the column layout.** Density, cell wrap
  and grouping stay device-wide, and the page and the selection are never saved: a view always
  opens at page 1 with nothing selected.
- **Unnamed tabs stay on the device.** A draft is kept in `localStorage` with the open tabs and
  never reaches `viewStore`. Naming it saves it.
- **Last write wins.** Two people editing one shared view overwrite each other, 800 ms after
  each change. The table has no merge or lock; a backend that needs one rejects the `save`.
- **A remote default view arrives after the first render.** `list()` resolves after mount, so
  on a new device the table first shows a tab seeded from the stored entry, then switches to
  the default if the user has not touched anything. `getInitialServerState` cannot see a remote
  default either. The built-in local store has neither delay.
- **The tabs need `tableId`.** Without one, `views` is ignored, with a warning in development.

## URL state

- **A router that validates or reshapes search params must let the table's keys through.**
  TanStack Router's `validateSearch`, or a schema in any router, that drops unknown keys or
  turns `page=2` into a number the table never sees will break `urlState`. The keys are `q`,
  `sort`, `page`, `size` and every filterable column's id.
- **One owner of the URL.** Do not use `useBrowserUrlState` beside a router; wrap the router
  instead (see the recipes). Two writers push competing history entries.
- **A server render shows the defaults.** `useBrowserUrlState` reads nothing on the server or
  during hydration, so the table applies the URL just after hydration. A router adapter that
  can read the request's URL on the server avoids the flash.
- **One table per URL.** Two tables with `urlState` on one page fight over `q`, `sort` and
  `page`. Give the second one no `urlState`.
- **Some column ids are reserved.** A filterable column called `q`, `sort`, `page` or `size`
  clashes with the table's own keys, and is kept out of the URL with a warning in development.
- **Values over 200 characters stay on the device.** The URL then carries `~` for that filter,
  which means "set, but not shared". A `custom` filter value that is not JSON gets the same.
- **Commas in a select value are written as `%2C`.** `,` joins the selected values, so a value
  that contains one is escaped. A link built by hand has to do the same.

## Row detail

- **The panel follows the row's id.** That is `row.id` unless `getRowId` returns something
  else, so a refetch that reorders the page leaves the panel on the same record. Rows without
  an `id` field need `getRowId`, or every row has the same id.
- **`onRowClick` wins the click.** With both `onRowClick` and `renderRowDetail`, a row click
  calls `onRowClick` and the panel opens only from a row action, through
  `context.openRowDetail()`.
- **`placeholderData` is expected.** Stepping past a server page keeps the panel on its row
  with a progress bar until the new page's rows arrive, and judges that by the first row
  changing, not by the page index. A page that comes back empty, fails, or takes over 10
  seconds stops the step there.
- **Focus returns to the row only after a close.** Escape or the close button puts focus back
  on the row once the panel has slid out. A filter, search, sort, view change or Back closes
  the panel and puts focus on the table instead, as does a close after a refetch dropped the
  row, so focus never lands on the page body.

## react-table 9 objects (2.0)

The pending 2.0 release moves the table onto react-table 9. The main mistakes, all in custom
cells, filters and anything that uses `useTableCore().table` or `useDataTable()`:

- **Do not destructure row, column, header or cell methods.** They live on a prototype.
  `const {getValue} = row` and `{...column}` lose them at runtime, with no type error. Call
  `row.getValue('total')`, `column.getIsSorted()` on the object.
- **State is `table.state`.** There is no `table.getState()`.
- **Start and end, not left and right.** `getStartLeafColumns()`, `getEndLeafColumns()`, and
  `initialColumnPinning={{start: [...], end: [...]}}`.
- **`getPrePaginatedRowModel()`**, not `getPrePaginationRowModel()`.
- **`table` changes identity** on every option or state change. A `useEffect` or `useMemo` that
  lists `table` as a dependency reruns each time.
- **Callback types take the feature set first.** Import `DataTableFeatures`:
  `CellContext<DataTableFeatures, Order, string>`, `Row<DataTableFeatures, Order>`.
- **A shared `renderFilter` must be generic:**
  `<T extends RowData>(props: CustomFilterProps<T>) => …`.
- **A `ColumnMeta` augmentation takes three type parameters:**
  `interface ColumnMeta<TFeatures extends TableFeatures, TData extends RowData, TValue>`.
- **`VisibilityState` is `ColumnVisibilityState`.**
- **A string `filterFn` or `sortFn` must be a registered name.** The README's "Upgrading from
  1.x" lists them. Anything else goes in as a function.
- **A column with no `sortFn` picks its sort from its first 10 rows.** `sortFn: 'basic'` gives
  the 1.x order back for small tables.

## Deprecations

| Deprecated                             | Use            | Removed in |
| -------------------------------------- | -------------- | ---------- |
| Column `sortingFn`                     | `sortFn`       | 3.0        |
| `initialColumnPinning` `{left, right}` | `{start, end}` | 3.0        |

Both still work until 3.0, with one development warning (per column for `sortingFn`).

Behaviour that changed in 2.0 without a deprecation: `cardTapAction` defaults to `'open'` when
`onRowClick` is set, so a card tap on a phone opens the row instead of selecting it. Pass
`cardTapAction="select"` for the 1.x behaviour.

## Defaults that surprise

- Filtering, global search, column ordering, column pinning and the Columns menu are **on** by
  default. Turn off what you do not want.
- `exportFileName` defaults to `'export'`, not to the `tableId`.
- `exportFormats` defaults to `['csv']`.

## Theme

- **No hardcoded colours.** The table reads `primary.main`, `divider`, `action.hover`,
  `action.selected`, `background.paper`, `typography.fontFamily`, `shape.borderRadius`, and
  your `MuiTableCell`, `MuiButton`, `MuiOutlinedInput`, `MuiChip` and `MuiPaper` overrides. Dark
  mode needs nothing extra.
- **Row height, padding, font size and header case come from props** (`density`,
  `headerCase`), and the table's own `sx` beats `styleOverrides` there. Set them per table, not
  in the theme.
- **Per-table escapes:** `containerSx` for layout, `getRowSx` for per-row styling, a column's
  `cell` for content. Use theme tokens in them (`'error.light'`, not a hex value).
- **String headers are capitalised** by `headerCase="capitalize"`. Pass `headerCase="none"` to
  keep acronyms and product names as written.

## Labels (i18n)

- **There is no i18n runtime.** The table ships English in `DEFAULT_LABELS` and takes
  `labels: Partial<DataTableLabels>`, merged over the defaults. Translation is the app's job.
- **Some labels are functions,** such as `pageOf(current, total)`, `activeFilters(count)` and
  `filterChip(column, operator, value)`. `api.md` lists them all.
- **Pass a stable object**, a module constant or memoized on the locale. A fresh object every
  render re-renders the table.
- **Column headers, `emptyMessage`, `globalFilterPlaceholder`, action labels and
  `confirmMessage` are yours**, so translate them where you pass them.
- **`dateFormats.display`** follows the user's locale; `dateFormats.value` is what reaches the
  server and changes only when the API wants something other than ISO.

## Column `meta`

`meta` is react-table's `ColumnMeta`, which this package does not augment. The table reads
`label` (export heading), `group` (Columns menu heading), `aggregate` and `formatAggregate`
(footer totals) at runtime, and ignores a value of the wrong type.
