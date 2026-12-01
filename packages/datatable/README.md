# @vt-labs/datatable

A server-driven React data table: TanStack Table for the engine, MUI for the shell.

## What makes it different

Most React tables assume the whole dataset is in the browser and treat server-side data as
an escape hatch. This one inverts that. The table owns pagination, sorting, filtering and
search state, persists it per `tableId`, and emits one consolidated `ServerTableState` for
the consumer to turn into query params. Client-side mode is the special case.

That ownership is the point. Nothing about that state is passed back in as a controlled
prop, which is what stops the two failures every hand-wired table eventually has: fetching
twice on mount, and showing page 5 of the previous filter's results.

## For coding agents

The package ships plain Markdown next to the build, in `node_modules/@vt-labs/datatable/docs/`:

- `api.md`: every export, with its props or options and their defaults.
- `recipes.md`: common tasks, taken from the Storybook stories and guides.
- `gotchas.md`: peers, providers, SSR, the theme and labels contract, and deprecations.

The JSDoc in the `.d.ts` files is authoritative; where a doc and a type disagree, trust the
type. The mistakes that come up most:

- Destructuring a method off a react-table 9 object. `const {getValue} = row` loses it at
  runtime, with no type error. Call `row.getValue(...)` on the object.
- Feeding one page of server data without `manualPagination` and `totalRows`, so the table
  pages the page it was given.
- Passing sorting or pagination back in as props. The table owns that state and reports it
  through `onServerStateChange`. The one exception is the current page, for a host filter
  outside the table: `pageIndex` with `onPageIndexChange` (see below).

## Install

```bash
pnpm add @vt-labs/datatable
```

The package itself has no `dependencies`. Everything it uses is a peer, so your app's copy
of React and MUI is the only copy in the bundle. Nine packages are required:

```bash
pnpm add react react-dom @mui/material @mui/icons-material @emotion/react @emotion/styled \
  @tanstack/react-table @mui/x-date-pickers dayjs
```

| Peer                                                         | Required | Needed for                                           |
| ------------------------------------------------------------ | -------- | ---------------------------------------------------- |
| `react` ^19, `react-dom` ^19                                 | yes      | everything                                           |
| `@mui/material` ^7 \|\| ^9, `@mui/icons-material` ^7 \|\| ^9 | yes      | the entire shell: table, toolbar, dialogs, icons     |
| `@emotion/react` ^11, `@emotion/styled` ^11                  | yes      | MUI's styling engine                                 |
| `@tanstack/react-table` ^9.3.1                               | yes      | the table engine (rows, columns, sorting model)      |
| `@mui/x-date-pickers` ^8 \|\| ^9, `dayjs` ^1.11              | yes      | the date filter, imported statically by the panel    |
| `@tanstack/react-query` ^5                                   | optional | only `useServerSidePagination`, behind its own entry |
| `write-excel-file` ^4                                        | optional | only `xlsx` export, and only when a user clicks it   |

The last two are the only genuinely optional ones, and they are the two marked `optional` in
`peerDependenciesMeta`. `@mui/x-date-pickers` and `dayjs` look conditional but are not: the
filter panel imports `DateFilter` at the top level, so a bundler resolves them whether or not
any column is configured with `filterConfig: {type: 'date'}`. `write-excel-file` is different
because the export path reaches it through `await import()`; nothing loads until the button
is pressed.

ESM only. React 19 and MUI v7 already require a modern toolchain, so there is no CJS build.
It needs Node 20 or later, because react-table 9 does.

## Setup

The table renders MUI components, so it needs MUI's providers from the host app. It brings
no provider of its own.

```tsx
import CssBaseline from '@mui/material/CssBaseline';
import {ThemeProvider, createTheme} from '@mui/material/styles';

const theme = createTheme();

export function App({children}: {children: React.ReactNode}) {
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      {children}
    </ThemeProvider>
  );
}
```

Two more, each only when you use the feature:

```tsx
// Date filters. Without this, MUI's DatePicker throws for a missing localization context.
import {LocalizationProvider} from '@mui/x-date-pickers';
import {AdapterDayjs} from '@mui/x-date-pickers/AdapterDayjs';

<LocalizationProvider dateAdapter={AdapterDayjs}>{children}</LocalizationProvider>;

// Only for useServerSidePagination, the one export that uses React Query.
import {QueryClientProvider} from '@tanstack/react-query';
```

There is nothing else to configure. No CSS import, no `<DataTableProvider>`, no global
registry: everything is a prop.

## Quick start, client-side

When the browser already holds the whole dataset, hand it over and the table does the rest:
sorting, filtering, search and paging are all local.

```tsx
import {DataTable} from '@vt-labs/datatable';
import type {DataTableColumnDef} from '@vt-labs/datatable';

interface Order {
  id: string;
  reference: string;
  customer: string;
  total: number;
  readonly [key: string]: unknown; // required by the RowData constraint
}

// A module constant, not an inline array: a new array every render rebuilds the table.
const columns: DataTableColumnDef<Order>[] = [
  {id: 'reference', accessorKey: 'reference', header: 'Reference', size: 120},
  {id: 'customer', accessorKey: 'customer', header: 'Customer'},
  {
    id: 'total',
    accessorKey: 'total',
    header: 'Total',
    align: 'right',
    cell: ({row}) => `$${row.original.total.toFixed(2)}`,
  },
];

export function OrdersTable({orders}: {orders: Order[]}) {
  return <DataTable columns={columns} data={orders} ariaLabel="Orders" />;
}
```

## Server-driven, the intended use

The table reports state; you turn it into a request. Two routes, depending on whether the
app already has a data layer.

### Route 1: your own API hooks (recommended)

`useTableServerState` seeds the page's state from the same persisted entry the table will
restore, so the first query already uses the persisted page size and no throwaway request
goes out at the default one.

```tsx
import {keepPreviousData, useQuery} from '@tanstack/react-query';
import {DataTable, useTableServerState} from '@vt-labs/datatable';
import {useMemo} from 'react';

export function OrdersPage() {
  // Same id as the DataTable below. It is the persistence key for both.
  const {serverState, onServerStateChange} = useTableServerState('orders', {
    pageSize: 25,
    sorting: [{id: 'placedAt', desc: true}],
  });

  const params = useMemo(() => {
    const {pagination, sorting, globalFilter, columnFilters} = serverState;
    return {
      page: pagination.pageIndex + 1, // most APIs are 1-indexed, TanStack is 0-indexed
      limit: pagination.pageSize,
      search: globalFilter || undefined,
      status: columnFilters.find((f) => f.id === 'status')?.value,
      sortBy: sorting[0]?.id,
      sortOrder: sorting[0]?.desc ? 'desc' : 'asc',
    };
  }, [serverState]);

  const {data, isLoading, isFetching, isError, refetch} = useQuery({
    queryKey: ['orders', params],
    queryFn: () => fetchOrders(params),
    placeholderData: keepPreviousData, // keeps the old page on screen while the next loads
  });

  return (
    <DataTable
      tableId="orders"
      columns={columns}
      pageSize={25} // the same defaults as the hook above: the table's are the ones that win
      initialSorting={[{id: 'placedAt', desc: true}]}
      data={data?.data ?? []} // one page, read defensively
      totalRows={data?.meta?.total ?? 0} // the real size, or the pager says "1 of 1"
      manualPagination
      manualSorting
      manualFiltering
      isLoading={isLoading}
      isFetching={isFetching}
      isError={isError}
      onRetry={refetch}
      onServerStateChange={onServerStateChange}
      ariaLabel="Orders"
    />
  );
}
```

### Route 2: the built-in React Query helper

For a page with no data layer of its own. `useServerSidePagination` owns the state, debounces
the search, builds the params and runs the query. This hook is the only place React Query
appears, which is why it sits behind `@vt-labs/datatable/server`: server mode itself does not
need it, and Route 1 above never imports it.

```tsx
import {DataTable} from '@vt-labs/datatable';
import {useServerSidePagination} from '@vt-labs/datatable/server';

export function OrdersPage() {
  const table = useServerSidePagination<Order>({
    queryKey: ['orders'], // request params are appended to this for you
    queryFn: (params) => api.get('/orders', {params}).then((r) => r.data),
    columns, // so each filter goes out with the operator its control means
    initialPageSize: 25,
    transformers: {
      // ServerSideParams is this package's vocabulary. Map it to your API's once, here.
      transformParams: (p) => ({page: p.page, limit: p.pageSize, search: p.globalFilter}),
    },
  });

  return (
    <DataTable
      columns={columns}
      data={table.data}
      totalRows={table.totalRows}
      manualPagination
      manualSorting
      manualFiltering
      isLoading={table.isLoading}
      isFetching={table.isFetching}
      isError={table.isError}
      onRetry={table.refetch}
      onServerStateChange={table.onServerStateChange}
      ariaLabel="Orders"
    />
  );
}
```

### The rules that come with server mode

- **`totalRows` is not optional.** `data.length` is one page; without the total the pager
  reports "1 of 1" and the user can never leave page one.
- **Do not feed state back in.** The table owns it. Build params from what
  `onServerStateChange` reports and pass nothing back.
- **Anything derived from `data` is derived from one page.** A footer total, "select all",
  and the built-in export all see the current page only. If a total has to mean the whole
  set, it comes from the server: pass it as `aggregates` and the footer shows it, while a
  column's `meta.aggregate` is ignored. For export, pass `exportRows` and the menu also
  offers every matching row (up to `exportRowLimit`, 10,000 by default); without it the menu
  says "Current page only".
- **Page reset is already handled.** The table returns to page 1 in the same commit as a
  filter change, so a consumer never has to reset it (and should not).
- **A filter outside the table holds the page itself.** Pass `pageIndex` (zero-based) and
  `onPageIndexChange`; the host's filter sets the index to 0, the table follows it in one
  emit, and the table's own pager moves are reported back. No second pager is needed.

## Persistence

Pass `tableId` and the table writes sorting, filters, search, column order, sizing,
visibility, pinning, density, cell wrap and page size to `localStorage`, then restores them
on the next mount. Omit it and the table is stateless, which is what a modal or a story usually wants.

Two tables sharing an id share their state, so a detail-page sub-list gets its own id even
when it reuses the same columns. `getTableStateStorageKey(tableId)` is exported for apps
migrating existing keys, and `clearTableStorage(tableId)` removes everything the table stored
for an id, views included, for when another user signs in on the same browser.

Pass `urlState` as well and search, sort, filters, page and page size also live in the URL,
so a pasted link reproduces the view and back undoes a filter. A URL holding any of the
table's keys wins over the stored state on load. `useBrowserUrlState()` is the adapter for an
app without a router; with one, a few lines wrap it (see `docs/recipes.md`). The package
imports no router.

Pass `views` too and the table keeps named views as tabs above the toolbar: each tab holds its
own filters, search, sort, page size and column layout, and saves itself as it changes. Views
live in `localStorage` by default; pass a `viewStore` with `list`, `save` and `remove` to keep
them on your backend. Unnamed tabs never leave the device.

## Row detail

Pass `renderRowDetail` and a row click opens the row in a panel beside the list, so a queue
can be worked through without leaving it. J and K, or the arrow keys, step to the next and
previous row, across pages, server pages included; Escape closes the panel and puts focus back
on the row. The panel follows the row by its id, so a refetch that reorders the page leaves
it in place. With `onRowClick` set the click stays yours, and a row action opens the panel
through `context.openRowDetail()`. See `docs/recipes.md`.

## Strings and translation

The package ships English and has no i18n runtime, because one would force every consumer
onto the same library. Pass the strings you have translated; the rest fall back.

```tsx
// Module constant: `labels` is compared by identity.
const FRENCH: Partial<DataTableLabels> = {
  globalSearch: 'Rechercher...',
  rowsPerPage: 'Lignes par page',
  pageOf: (current, total) => `Page ${current} sur ${total}`,
};

<DataTable labels={FRENCH} columns={columns} data={rows} />;
```

## Fitting the app's own components

Three pieces of the table would otherwise look imported. All three are props.

```tsx
<DataTable
  // Replaces the built-in confirmation for a destructive bulk action, so the app does not
  // end up with two dialogs that look different. Same props the built-in one takes.
  slots={{confirmDialog: AppConfirmDialog}}
  // What the date filter shows, and what it puts on the wire. Defaults are DD/MM/YYYY
  // and YYYY-MM-DD.
  dateFormats={{display: 'MM/DD/YYYY', value: 'YYYY-MM-DD'}}
  columns={columns}
  data={rows}
/>
```

It works the other way too. If the app has no confirmation dialog of its own, the table's is
exported, so a detail page can use the same one instead of building a near-match:

```tsx
import {ConfirmDialog} from '@vt-labs/datatable';

<ConfirmDialog
  open={isConfirming}
  onClose={() => setIsConfirming(false)}
  onConfirm={() => deleteOrder(id)} // may return a promise; the dialog waits on it
  title="Delete order"
  message="SW-1000 will be removed. This cannot be undone."
  confirmLabel="Delete"
  confirmColor="error"
/>;
```

No `DataTable` needs to be anywhere above it. `open` stays the caller's state: the dialog
disables both buttons while `onConfirm` runs, but closing is the caller's to do. Its props
are `DataTableConfirmProps`, the same type `slots.confirmDialog` takes, so a wrapper that
fixes `confirmColor` for the app can be passed straight back in as the slot.

The toolbar takes controls of the app's own. `toolbarContent` renders whatever it is given
right after the search box, ahead of the table's own buttons:

```tsx
<DataTable toolbarContent={<StatusFilterMenu value={status} onChange={setStatus} />} columns={columns} data={rows} />
```

The table holds none of that control's state, and its active-filter chip and **Reset
filters** do not count it. Give an icon button an `aria-label`: the table adds no label
around it. `showToolbar={false}` hides it with the rest of the toolbar.

## Theming

No colour, font or radius is hardcoded. The table reads `primary.main`, `divider`,
`text.secondary`, `action.hover` and the rest from the active MUI theme, so it takes on the
host app's look through `createTheme` alone. A table that looks different in two apps is
usually those apps' `MuiTableCell` and `MuiTableRow` overrides, not this package.

## Upgrading from 1.x

2.0 moves the table onto `@tanstack/react-table` 9. Upgrade your own copy in the same change,
to ^9.3.1, and run Node 20 or later. With react-table 8 still installed, the two majors'
types do not match, and the errors point at your columns rather than at the version.

Saved preferences carry over. Pins saved by 1.x load in the new shape, and the stored entry
is rewritten once on first load. Going back to 1.x after that keeps the order, the sizes and
the visibility, but drops the pins.

**Pinning is `{start, end}`.** `{left, right}` still works in `initialColumnPinning` until
3.0, with one warning in development. The pinning in the context value is `{start, end}` only.

```tsx
// 1.x
<DataTable initialColumnPinning={{left: ['name'], right: ['actions']}} … />
// 2.0
<DataTable initialColumnPinning={{start: ['name'], end: ['actions']}} … />
```

**`sortingFn` is `sortFn`.** `sortingFn` still works until 3.0, with one warning per column in
development. A string `filterFn` or `sortFn` must be a name the package registers. That is
every name react-table 8 resolved: `includesString`, `includesStringSensitive`,
`equalsString`, `arrIncludes`, `arrIncludesSome`, `arrIncludesAll`, `equals`, `weakEquals`
and `inNumberRange` for filters, plus react-table 9's `inDateRange`, and `alphanumeric`, `alphanumericCaseSensitive`,
`text`, `textCaseSensitive`, `datetime`, `basic` and `'auto'` for sorting. Anything else goes
in as a function.

```ts
// 1.x
{accessorKey: 'name', header: 'Name', sortingFn: 'alphanumeric'}
// 2.0
{accessorKey: 'name', header: 'Name', sortFn: 'alphanumeric'}
```

**A column with no `sortFn` may sort differently.** It picks its sort from its first 10 rows.
On 1.x a table of 10 rows or fewer always got the basic order, a react-table 8 bug, so
`'item 10'` came before `'item 2'`. It now sorts alphanumerically, as longer tables already
did. `sortFn: 'basic'` keeps the old order.

**The `table` you get back is a react-table 9 table.** That covers `useTableCore()`,
`useDataTable()` and the `table` in `FilterComponentProps`. State is on `table.state`, the
pinned-side methods are `getStart*` and `getEnd*`, and `getPrePaginationRowModel()` is
`getPrePaginatedRowModel()`.

```ts
// 1.x
const sorting = table.getState().sorting;
const pinned = table.getLeftLeafColumns();
// 2.0
const sorting = table.state.sorting;
const pinned = table.getStartLeafColumns();
```

The object also changes identity whenever an option or a slice of state changes, so an effect
or memo that lists `table` as a dependency runs again each time. Rows, columns, headers and
cells keep their methods on a prototype: `const {getValue} = row` or `{...column}` loses them
at runtime, with no type error. Call the methods on the object.

**Callback types take the feature set first.** `Row`, `Column`, `Cell`, `CellContext` and
`HeaderContext` are react-table 9 types. Import `DataTableFeatures` to type a renderer written
outside the column array:

```ts
import type {CellContext} from '@tanstack/react-table';
import type {DataTableFeatures} from '@vt-labs/datatable';

// 1.x: (ctx: CellContext<Order, string>) => …
const renderTotal = (ctx: CellContext<DataTableFeatures, Order, string>) => ctx.getValue();
```

**A shared filter renderer must be generic.** Columns are now exact about their row type, so
a `renderFilter` typed against plain `CustomFilterProps` no longer fits a column of `Order`.
`CustomFilterProps`, `ColumnEditConfig`, `EditCellProps`, `CellEventHandlers`,
`TableEventHandlers` and `UseInlineEditReturn` also require their row type to extend
`RowData`.

```ts
// 1.x
const renderFilter = (props: CustomFilterProps) => …;
// 2.0
const renderFilter = <T extends RowData>(props: CustomFilterProps<T>) => …;
```

**A `ColumnMeta` augmentation takes three type parameters.** The react-table 8 version no
longer compiles.

```ts
// 1.x
declare module '@tanstack/react-table' {
  interface ColumnMeta<TData extends RowData, TValue> {
    align?: 'left' | 'right';
  }
}
// 2.0
declare module '@tanstack/react-table' {
  interface ColumnMeta<TFeatures extends TableFeatures, TData extends RowData, TValue> {
    align?: 'left' | 'right';
  }
}
```

**`VisibilityState` is `ColumnVisibilityState`** in react-table 9, if you import it to type
`initialColumnVisibility` or `onColumnVisibilityChange`. The shape is the same.

**On a phone, a card tap opens the row when `onRowClick` is set.** `cardTapAction` defaults to
`'open'` then, and stays `'select'` without `onRowClick`. Pass `cardTapAction: 'select'` to
keep the 1.x behaviour.

## Public surface

`DataTable` is the product. Its parts (headers, cells, toolbar, pager) are deliberately not
exported: exporting them would freeze the internal composition into the contract.
`ConfirmDialog` is the exception, because it is a whole component the table happens to use
rather than a part of its composition.

| Export                                              | What it is                                       |
| --------------------------------------------------- | ------------------------------------------------ |
| `DataTable`                                         | the component                                    |
| `ConfirmDialog`                                     | the confirmation, usable on its own              |
| `useTableServerState`, `getInitialServerState`      | server-state seeding for a list page             |
| `urlState`, `useBrowserUrlState`                    | table state in the URL, with no router needed    |
| `serializeTableSearch`, `parseTableSearch`          | the URL codec, for an adapter of your own        |
| `views`, `viewStore`, `DataTableViewStore`          | saved views as tabs, kept locally or on your API |
| `renderRowDetail`, `RowActionContext`               | a row opened in a panel, stepped with J and K    |
| `DEFAULT_LABELS`, `DataTableLabels`                 | strings and their type                           |
| `getTableStateStorageKey`, `DEFAULT_STORAGE_PREFIX` | persistence keys, for migrating an app           |
| `clearTableStorage`, `getViewsStorageKey`, …        | clear one user's stored state and views          |
| `useDataTable`, `useTableUI`, `useTableCore`, …     | context, for custom cells that need table state  |
| `DataTableFeatures`                                 | the feature set, for typing a renderer by hand   |
| `DEFAULT_PAGE_SIZE`, `DENSITY_CONFIG`, …            | the defaults, so an app can match them           |
| `useInlineEdit`                                     | inline row editing; `onSave` is your own write   |
| `slots`, `dateFormats`                              | swap in the app's confirm dialog and date format |
| `toolbarContent`                                    | your own controls in the toolbar, after search   |
| `exportRows`, `exportRowLimit`                      | export every matching row, not just the page     |
| `BulkActionResult`, `onBulkActionResult`            | a bulk action that fails for some rows only      |
| `cardTapAction`                                     | a card tap that opens the row and nothing else   |
| `@vt-labs/datatable/server`                         | `useServerSidePagination` (needs React Query)    |

Every prop is documented in `types.ts` with the gotcha attached, and rendered as a prop
table in Storybook.

## Storybook

```bash
pnpm storybook   # from the repo root
```

The stories are the demo, the interaction tests and the accessibility checks at once. Start
with **Guides → Getting started** and **Guides → Server-side data**.

## License

[MIT](LICENSE).
