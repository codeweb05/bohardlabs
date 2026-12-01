# Recipes

Task-shaped examples, each taken from a Storybook story or one of the guides in
`src/docs/*.mdx`. The examples use an `Order` row:

```ts
import type {DataTableColumnDef} from '@vt-labs/datatable';

interface Order {
  readonly id: string;
  readonly reference: string;
  readonly customer: string;
  readonly status: 'pending' | 'paid' | 'cancelled';
  readonly total: number;
  readonly [key: string]: unknown; // RowData needs the index signature
}

const columns: DataTableColumnDef<Order>[] = [
  {id: 'reference', accessorKey: 'reference', header: 'Reference', size: 120},
  {id: 'customer', accessorKey: 'customer', header: 'Customer'},
  {
    id: 'status',
    accessorKey: 'status',
    header: 'Status',
    enableFiltering: true,
    filterConfig: {
      type: 'select',
      options: [
        {label: 'Pending', value: 'pending'},
        {label: 'Paid', value: 'paid'},
        {label: 'Cancelled', value: 'cancelled'},
      ],
    },
  },
  {id: 'total', accessorKey: 'total', header: 'Total', align: 'right'},
];
```

Declare `columns` at module level or in `useMemo`. A new array on every render rebuilds the
table.

## 1. A client-side table

The whole dataset is already in the browser. Sorting, filtering, search and paging happen
locally, with no extra props. Story: `Default`.

```tsx
import {DataTable} from '@vt-labs/datatable';

<DataTable columns={columns} data={orders} ariaLabel="Orders" />;
```

## 2. Server-driven, with your own data hooks

The table owns the state and reports it. The page turns it into query params. Seed the state
with `useTableServerState` so the first request already uses the persisted page size. Guide:
`ServerSideData.mdx`. Story: `ServerSide`.

```tsx
import {keepPreviousData, useQuery} from '@tanstack/react-query';
import {DataTable, useTableServerState} from '@vt-labs/datatable';

function OrdersPage() {
  const {serverState, onServerStateChange} = useTableServerState('orders', {pageSize: 25});

  const params = {
    page: serverState.pagination.pageIndex + 1, // most APIs are 1-indexed
    limit: serverState.pagination.pageSize,
    search: serverState.globalFilter || undefined,
    sortBy: serverState.sorting[0]?.id,
    sortOrder: serverState.sorting[0]?.desc ? 'desc' : 'asc',
  };

  const {data, isLoading, isFetching, isError, refetch} = useQuery({
    queryKey: ['orders', params],
    queryFn: () => fetchOrders(params),
    placeholderData: keepPreviousData,
  });

  return (
    <DataTable
      tableId="orders"
      columns={columns}
      pageSize={25} // same default as the hook
      data={data?.data ?? []}
      totalRows={data?.meta?.total ?? 0}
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

React Query is not required here. Any fetching layer works; the table only needs `data`,
`totalRows` and the loading flags.

## 3. Server-driven, with `useServerSidePagination`

For a page with no data layer of its own. The hook owns the state, debounces the search, builds
the params and runs the query. Needs a `QueryClientProvider`. Guide: `ServerSideData.mdx`.

```tsx
import {DataTable} from '@vt-labs/datatable';
import {useServerSidePagination} from '@vt-labs/datatable/server';

const table = useServerSidePagination<Order>({
  queryKey: ['orders'], // the params are appended for you
  queryFn: (params) => api.get('/orders', {params}).then((r) => r.data),
  columns, // so each filter goes out with its control's operator
  initialPageSize: 25,
  transformers: {
    transformParams: (p) => ({page: p.page, limit: p.pageSize, search: p.globalFilter}),
  },
});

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
/>;
```

`queryFn` must resolve to `{data, meta: {total, …}}`. If your API returns another shape, add
`transformers.transformResponse` rather than changing the API.

## 4. Row actions and bulk actions with partial failure

Row actions go in a per-row menu. Bulk actions act on the selection, and a `confirmMessage`
asks first. Return a `BulkActionResult` when some rows can fail on their own: the failed ones
stay selected for a retry. Stories: `RowActions`, `SelectionPartialFailure`.

```tsx
import VisibilityIcon from '@mui/icons-material/Visibility'; // deep path, never the barrel
import type {BulkAction, RowAction} from '@vt-labs/datatable';

const rowActions: RowAction<Order>[] = [
  {id: 'view', label: 'View', icon: <VisibilityIcon />, onClick: (o) => navigate(`/orders/${o.id}`)},
  {
    id: 'cancel',
    label: 'Cancel order',
    color: 'error',
    divider: true,
    hidden: (o) => o.status === 'cancelled',
    onClick: (o) => void cancelOrder(o.id),
  },
];

const bulkActions: BulkAction<Order>[] = [
  {
    id: 'paid',
    label: 'Mark as paid',
    confirmMessage: (count) => `Mark ${count} orders as paid?`,
    onClick: async (rows) => {
      const {ok, errors} = await markPaid(rows.map((r) => r.id));
      return {succeeded: ok, failed: errors.map((e) => e.id)};
    },
  },
];

<DataTable
  columns={columns}
  data={orders}
  enableRowSelection={(row) => row.original.status !== 'cancelled'}
  rowActions={rowActions}
  bulkActions={bulkActions}
  onBulkActionResult={(action, result) => toast(`${result.failed.length} failed`)}
  ariaLabel="Orders"
/>;
```

In server mode "select all" selects the page. With `bulkActionsPosition="sticky"` the bar
offers "Select all N matching", and the action gets `context.allMatching: true`: act on
`context.state`'s filters, not on the ids. Story: `StickyBulkBar`.

## 5. Export the current page, or every matching row

The built-in export writes the rows the table holds, so in server mode that is one page. Pass
`exportRows` to also offer every row the filters match. Stories: `Exporting`,
`ExportAllMatching`.

```tsx
<DataTable
  columns={columns}
  data={page.data}
  totalRows={page.meta.total}
  manualPagination
  enableExport
  exportFormats={['csv', 'xlsx']} // xlsx needs the write-excel-file peer
  exportFileName="orders"
  exportRows={(state) => fetchAllOrders(state.sorting, state.columnFilters, state.globalFilter)}
  exportRowLimit={10000}
  ariaLabel="Orders"
/>
```

`exportRows` gets the same `ServerTableState` that `onServerStateChange` reports. Ignore
`pagination` and ask for everything the filters match. To have the server build the file
instead, pass `onExport`. Story: `ExportHandler`.

## 6. Footer totals

Set `meta.aggregate` on a column. Client-side, the total covers every row the filters keep,
not just the page. Story: `Totals`.

```tsx
const withTotals: DataTableColumnDef<Order>[] = columns.map((column) => {
  if (column.id === 'reference') return {...column, meta: {aggregate: 'count'}};
  if (column.id === 'total') return {...column, meta: {aggregate: 'sum', formatAggregate: formatMoney}};
  return column;
});

<DataTable columns={withTotals} data={orders} ariaLabel="Orders" />;
```

In server mode the table never computes a total from one page. Pass the API's totals instead:
`aggregates={{total: response.meta.sumTotal}}`.

## 7. Translate the table's strings

The table ships English. Pass the keys you need in `labels`; the rest fall back to
`DEFAULT_LABELS`. Some labels are functions. Keep the object stable. Story:
`TranslatedLabels`.

```tsx
import type {DataTableLabels} from '@vt-labs/datatable';

const FR_LABELS: Partial<DataTableLabels> = {
  globalSearch: 'Rechercher dans toutes les colonnes...',
  rowsPerPage: 'Lignes par page',
  pageOf: (current, total) => `Page ${current} sur ${total}`,
  activeFilters: (count) => `${count} filtre(s) actif(s)`,
};

<DataTable columns={columns} data={orders} labels={FR_LABELS} ariaLabel="Commandes" />;
```

Column headers are yours, so translate them where you build `columns`, and rebuild the array
when the locale changes. For acronyms or product names in a header, pass `headerCase="none"`.

## 8. Fit the host app: toolbar controls, its own confirm dialog, date format

`toolbarContent` places your controls after the search box. `slots.confirmDialog` swaps in
the app's own dialog. `dateFormats` sets what the date filter shows and what it sends. Guide:
`Theming.mdx`. Story: `ToolbarContent`.

```tsx
import type {DataTableSlots} from '@vt-labs/datatable';

const slots: DataTableSlots = {confirmDialog: AppConfirmDialog}; // module constant

<DataTable
  columns={columns}
  data={orders}
  toolbarContent={<StatusFilterMenu value={status} onChange={setStatus} />}
  slots={slots}
  dateFormats={{display: 'MM/DD/YYYY', value: 'YYYY-MM-DD'}}
  ariaLabel="Orders"
/>;
```

`AppConfirmDialog` takes `DataTableConfirmProps`. It must call `onConfirm` and `onClose`,
await `onConfirm`, and stay closed while `open` is false. A filter set from
`toolbarContent` is yours to count and reset; the table's "Reset filters" covers only its own.

## 9. Keep the table's state in the URL

Pass `urlState` and the table keeps search, sort, filters, page and page size in the query
string, so a link reproduces the view and back undoes a filter. Story: `DataTable/URL state`.

With no router, use the built-in adapter:

```tsx
import {DataTable, useBrowserUrlState} from '@vt-labs/datatable';

function OrdersPage() {
  const urlState = useBrowserUrlState();
  return <DataTable columns={columns} data={orders} urlState={urlState} ariaLabel="Orders" />;
}
```

With a router, the router owns the URL, so wrap it instead. An adapter reads and writes the
raw search string. Build it in `useMemo` keyed on the search: a new adapter object is how the
table hears about back and forward when there is no `subscribe`. The package imports none of
these routers.

TanStack Router:

```tsx
import {useLocation, useRouter} from '@tanstack/react-router';
import type {DataTableUrlState} from '@vt-labs/datatable';

function useRouterUrlState(): DataTableUrlState {
  const router = useRouter();
  const {pathname, searchStr} = useLocation();
  return useMemo(
    () => ({
      read: () => new URLSearchParams(searchStr),
      write: (params, {replace}) => {
        const query = params.toString();
        // Keep the hash, as useBrowserUrlState does. `write` only runs in the browser.
        const href = (query ? `${pathname}?${query}` : pathname) + window.location.hash;
        if (replace) router.history.replace(href);
        else router.history.push(href);
      },
    }),
    [router, pathname, searchStr],
  );
}
```

React Router:

```tsx
import {useSearchParams} from 'react-router';

function useRouterUrlState(): DataTableUrlState {
  const [searchParams, setSearchParams] = useSearchParams();
  return useMemo(
    () => ({
      read: () => new URLSearchParams(searchParams),
      write: (params, {replace}) => setSearchParams(params, {replace}),
    }),
    [searchParams, setSearchParams],
  );
}
```

Next.js App Router (in a `'use client'` file):

```tsx
import {usePathname, useRouter, useSearchParams} from 'next/navigation';

function useRouterUrlState(): DataTableUrlState {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  return useMemo(
    () => ({
      read: () => new URLSearchParams(searchParams.toString()),
      write: (params, {replace}) => {
        const query = params.toString();
        // Keep the hash, as useBrowserUrlState does. `write` only runs in the browser.
        const href = (query ? `${pathname}?${query}` : pathname) + window.location.hash;
        if (replace) router.replace(href, {scroll: false});
        else router.push(href, {scroll: false});
      },
    }),
    [router, pathname, searchParams],
  );
}
```

For a server-driven table, seed the first query from the same URL so it matches the table's
mount emit and only one request fires. Take the search from the router, which also works in a
server render:

```tsx
// React Router or Next.js. With TanStack Router: new URLSearchParams(useLocation().searchStr).
const [searchParams] = useSearchParams(); // Next.js: const searchParams = useSearchParams();
const {serverState, onServerStateChange} = useTableServerState('orders', {
  search: new URLSearchParams(searchParams.toString()),
  columns,
});
```

In a client-only app with `useBrowserUrlState`, `new URLSearchParams(window.location.search)`
does the same. Do not use it in a page that renders on the server: `window` does not exist
during that render, and reading it throws.

`getInitialServerState('orders', {}, {search, columns})` does the same in a router loader.

## 10. Saved views

Pass `views` with a `tableId` and the table shows named views as tabs above the toolbar. They
live in `localStorage` until you pass a `viewStore`. Story: `DataTable/Saved views`.

```tsx
<DataTable tableId="orders" views columns={columns} data={orders} ariaLabel="Orders" />
```

To keep views on your backend, pass a store. With React Query, a store is three calls to your
API, and the cache is refreshed after each write:

```tsx
import {useQueryClient} from '@tanstack/react-query';
import type {DataTableViewStore, SavedView} from '@vt-labs/datatable';

function useViewStore(): DataTableViewStore {
  const queryClient = useQueryClient();
  return useMemo(
    () => ({
      list: (tableId) =>
        queryClient.fetchQuery({
          queryKey: ['views', tableId],
          queryFn: () => api.get<SavedView[]>(`/views/${tableId}`),
        }),
      save: async (tableId, view) => {
        // Resolve with what the server stored: a new id is adopted by the table.
        const saved = await api.put<SavedView>(`/views/${tableId}/${view.id}`, view);
        await queryClient.invalidateQueries({queryKey: ['views', tableId]});
        return saved;
      },
      remove: async (tableId, viewId) => {
        await api.delete(`/views/${tableId}/${viewId}`);
        await queryClient.invalidateQueries({queryKey: ['views', tableId]});
      },
    }),
    [queryClient],
  );
}
```

`api` stands for your own HTTP client. Store `view.state` as a JSON column. When the user
moves the default, the table saves both views, so the endpoint does not have to clear the old
flag. A rejected promise shows "Not saved, retry" on the tab and keeps the change on the device.

Views and URL state work together. The URL follows the tab in front, and a tab switch replaces
the URL rather than pushing an entry, so back does not step through tabs. A shared link that
matches an open tab brings it to the front; one that matches none opens in a new unnamed tab.
For a server-driven table, seed with `views` too, so the first query matches the tab the table
opens on:

```tsx
const {serverState, onServerStateChange} = useTableServerState('orders', {
  search: new URLSearchParams(searchParams.toString()),
  columns,
  views: true,
});

<DataTable
  tableId="orders"
  views
  urlState={urlState}
  columns={columns}
  data={data?.data ?? []}
  totalRows={data?.meta?.total ?? 0}
  manualPagination
  manualSorting
  manualFiltering
  onServerStateChange={onServerStateChange}
  ariaLabel="Orders"
/>;
```

Stored views hold search text. On a browser that several people sign in to, clear each table's
keys when the user changes, once the tables have unmounted (a mounted table writes its entry
again on unmount):

```tsx
import {clearTableStorage} from '@vt-labs/datatable';

const TABLE_IDS = ['orders', 'customers', 'invoices'] as const;

function onSignedIn(userId: string) {
  // The id of the last user to sign in on this browser, kept by the app.
  if (localStorage.getItem('lastUserId') !== userId) {
    for (const tableId of TABLE_IDS) clearTableStorage(tableId);
    localStorage.setItem('lastUserId', userId);
  }
}
```

`clearTableStorage` never throws. It leaves a `viewStore`'s views alone, since those are on
your backend and belong to the user.

## 11. Work through rows in a detail panel

Pass `renderRowDetail` and a row click opens the row in a panel beside the list. J and K (or
the arrow keys) step through the rows, across pages, and Escape returns focus to the row.
Story: `DataTable/Row detail`.

```tsx
<DataTable
  columns={columns}
  data={orders}
  renderRowDetail={(order) => <OrderSummary order={order} />}
  ariaLabel="Orders"
/>
```

Server paging needs nothing more than the server-driven setup. Stepping past the last row
asks for the next page through `onServerStateChange` and opens its first row when it arrives; the count under the heading runs to `totalRows`. Keep the previous page on screen
while the next one loads (`placeholderData: keepPreviousData` in React Query) and the panel
waits on its row with a progress bar.

When the row click already navigates, keep `onRowClick` and open the panel from a row action
instead:

```tsx
const rowActions: RowAction<Order>[] = [
  {id: 'preview', label: 'Preview', onClick: (_order, {openRowDetail}) => openRowDetail()},
];

<DataTable
  columns={columns}
  data={orders}
  onRowClick={(order) => navigate(`/orders/${order.id}`)}
  rowActions={rowActions}
  renderRowDetail={(order) => <OrderSummary order={order} />}
  ariaLabel="Orders"
/>;
```

`rowDetailPosition="bottom"` opens the panel over the lower half of the screen instead. On a
phone it takes the whole screen either way, and a card tap opens it.

### Keep the open row in the route

With `rowDetailId` the open row lives in the app's state, so a link to `/orders/SW-1034`
opens the panel. This is TanStack Router, with an optional `$orderId` param on the list route.
Story: `DataTable/Row detail/Controlled By Route`.

```tsx
import {useQuery} from '@tanstack/react-query';
import {createFileRoute, useNavigate} from '@tanstack/react-router';

export const Route = createFileRoute('/orders/{-$orderId}')({component: OrdersPage});

function OrdersPage() {
  const {orderId} = Route.useParams();
  const navigate = useNavigate({from: Route.fullPath});
  const orders = useOrders(); // the page of rows, as in recipe 2
  // A shared link may name an order that is on another page: fetch it by id.
  const onPage = orders.data?.rows.some((order) => order.id === orderId);
  const linked = useQuery({
    queryKey: ['order', orderId],
    queryFn: () => fetchOrder(orderId!),
    enabled: orderId !== undefined && orders.data !== undefined && !onPage,
  });

  return (
    <DataTable
      {...orders.tableProps}
      renderRowDetail={(order) => <OrderSummary order={order} />}
      rowDetailId={orderId ?? null}
      rowDetailRow={linked.data}
      onRowDetailChange={(id) => navigate({params: {orderId: id ?? undefined}, search: (prev) => prev, replace: true})}
      ariaLabel="Orders"
    />
  );
}
```

- `replace: true` keeps J and K from filling the history with one entry per row. Use a push
  when Back should close the panel instead.
- The table does not call `onRowDetailChange` for a change that came from the route, so Back
  and Forward move the panel without writing the URL again.
- A row on another page opens on `rowDetailRow`, with "-" for its place in the count and the
  step buttons off. Without the fetch, the panel opens once a page holding that id arrives.
- A filter or search change closes the panel and calls `onRowDetailChange(null, null)`, which
  takes the param out of the URL.

## 12. A filter outside the table that resets the page

When the filters live in the host's own bar rather than in the table, the host holds the
page too. `pageIndex` is zero-based; the table follows it and reports its own pager's moves
through `onPageIndexChange`, so the host needs no pager of its own.
Story: `DataTable/DataTable/Host-controlled page`.

```tsx
function OrdersPage() {
  const [status, setStatus] = useState<Order['status'] | 'all'>('all');
  const [page, setPage] = useState(0);
  const orders = useOrders({status, page, pageSize: 25}); // your own query

  return (
    <>
      <StatusFilter
        value={status}
        onChange={(next) => {
          setStatus(next);
          setPage(0); // the table follows, in the same emit
        }}
      />
      <DataTable
        columns={columns}
        data={orders.data?.rows ?? []}
        totalRows={orders.data?.total ?? 0}
        manualPagination
        pageSize={25}
        pageIndex={page}
        onPageIndexChange={setPage}
        ariaLabel="Orders"
      />
    </>
  );
}
```

- The table does not call `onPageIndexChange` for a change that came from `pageIndex`, so
  writing it back causes no loop.
- A search or filter inside the table still returns it to page one, and that move is reported.
