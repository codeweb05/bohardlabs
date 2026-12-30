# API reference

Every export of `@vt-labs/datatable` and `@vt-labs/datatable/server`, with its props or
options, the default, and one line on each. It is a map, not the contract: the JSDoc in the
shipped `.d.ts` files is authoritative, and where this page and the types disagree, the types
win.

Written against 2.0, the react-table 9 release. `gotchas.md` has what changed from 1.x.

## Entry points

| Import                      | What it holds                                                                               |
| --------------------------- | ------------------------------------------------------------------------------------------- |
| `@vt-labs/datatable`        | `DataTable`, `ConfirmDialog`, the hooks, the URL codec, the constants and every public type |
| `@vt-labs/datatable/server` | `useServerSidePagination` and its types. The only import that needs React Query             |

## Components

### `DataTable<TData extends RowData>(props: DataTableProps<TData>)`

The table. `columns` and `data` are the only required props. Everything below is optional.

#### Data and identity

| Prop        | Type                                   | Default      | What it does                                                                                          |
| ----------- | -------------------------------------- | ------------ | ----------------------------------------------------------------------------------------------------- |
| `columns`   | `readonly DataTableColumnDef<TData>[]` | required     | Column definitions. Keep the array's identity stable (module constant or `useMemo`).                  |
| `data`      | `readonly TData[]`                     | required     | The rows. In server mode, one page.                                                                   |
| `totalRows` | `number`                               | no default   | Rows on the server across all pages. Required with `manualPagination`.                                |
| `tableId`   | `string`                               | no default   | Persistence key in `localStorage`. Omit it for a stateless table. Two tables with one id share state. |
| `urlState`  | `DataTableUrlState`                    | no default   | Keep search, sort, filters, page and page size in the URL. See [URL state](#url-state).               |
| `views`     | `boolean`                              | `false`      | Saved views as tabs above the toolbar. Needs `tableId`. See [Saved views](#saved-views).              |
| `viewStore` | `DataTableViewStore`                   | localStorage | Where saved views are kept, with `views`. Pass one to keep them on your backend.                      |
| `getRowId`  | `(row: TData) => string`               | `row.id`     | Row identity. Selection and expansion are keyed by it.                                                |

#### Loading and errors

| Prop         | Type             | Default    | What it does                                                                                        |
| ------------ | ---------------- | ---------- | --------------------------------------------------------------------------------------------------- |
| `isLoading`  | `boolean`        | `false`    | First load. Skeleton in place of the body, toolbar stays mounted.                                   |
| `isFetching` | `boolean`        | `false`    | A refetch while rows are on screen. A subtle indicator, rows stay.                                  |
| `isError`    | `boolean`        | `false`    | Error state in place of the body. Its title and message are an alert, announced by a screen reader. |
| `error`      | `string \| null` | no default | Message for the error state.                                                                        |
| `onRetry`    | `() => void`     | no default | Adds a retry button to the error state. Pass React Query's `refetch`.                               |

#### Server mode

| Prop                  | Type                                       | Default    | What it does                                                                                    |
| --------------------- | ------------------------------------------ | ---------- | ----------------------------------------------------------------------------------------------- |
| `manualPagination`    | `boolean`                                  | `false`    | The server pages. The table renders `data` as given and sizes the pager from `totalRows`.       |
| `manualSorting`       | `boolean`                                  | `false`    | The server sorts. Header clicks update state, rows are not reordered locally.                   |
| `manualFiltering`     | `boolean`                                  | `false`    | The server filters. Filter UI emits state, rows are not removed locally.                        |
| `onServerStateChange` | `(state: ServerTableState) => void`        | no default | Fires once on mount with the resolved state, then on every page, sort, filter or search change. |
| `aggregates`          | `Readonly<Record<string, number \| null>>` | no default | Footer totals the API computed, by column id. Read in server mode only.                         |

#### Pagination

| Prop                | Type                          | Default                              | What it does                                                                                                   |
| ------------------- | ----------------------------- | ------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| `enablePagination`  | `boolean`                     | `true`                               | Render the pager and page the rows.                                                                            |
| `pageSize`          | `number`                      | `DEFAULT_PAGE_SIZE` (50)             | Page size for the first render. A persisted size wins.                                                         |
| `pageSizeOptions`   | `readonly number[]`           | `DEFAULT_PAGE_SIZE_OPTIONS`          | Choices in the rows-per-page menu: 10, 25, 50, 100.                                                            |
| `pageIndex`         | `number`                      | no default (the table keeps its own) | The current page, zero-based. The table follows it whenever it changes. See [Host-held page](#host-held-page). |
| `onPageIndexChange` | `(pageIndex: number) => void` | no default                           | Reports the pager's own moves, and a filter's reset to 0. Not called for a change `pageIndex` made.            |
| `showPagination`    | `boolean`                     | `true`                               | Render the pager. `enablePagination={false}` is what stops paging.                                             |

#### Sorting

| Prop              | Type           | Default | What it does                                                     |
| ----------------- | -------------- | ------- | ---------------------------------------------------------------- |
| `enableSorting`   | `boolean`      | `true`  | Sortable headers. A column opts out with `enableSorting: false`. |
| `enableMultiSort` | `boolean`      | `false` | Shift-click adds a second and third sort.                        |
| `initialSorting`  | `SortingState` | `[]`    | Sort for the first render. A persisted sort wins.                |

#### Filtering and search

| Prop                      | Type                   | Default                                        | What it does                                                                                          |
| ------------------------- | ---------------------- | ---------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `enableFiltering`         | `boolean`              | `true`                                         | Column filters for the table. Each column gets a text box, or what its `filterConfig` says.           |
| `enableGlobalFilter`      | `boolean`              | `true`                                         | The toolbar search box. Debounced.                                                                    |
| `enableFilterChips`       | `boolean`              | `false`                                        | One removable chip per active filter, under the toolbar.                                              |
| `filterPanelCloseSide`    | `'start' \| 'end'`     | `'start'`                                      | Which end of the filter panel's header holds the close button. `'end'` puts it last, after Clear all. |
| `globalFilterPlaceholder` | `string`               | no default                                     | Search box placeholder and accessible name.                                                           |
| `globalFilterHelperText`  | `string`               | no default                                     | Helper text under the search box. Say which fields the server matches.                                |
| `initialFilters`          | `ColumnFiltersState`   | `[]`                                           | Column filters for the first render. Persisted filters win.                                           |
| `initialGlobalFilter`     | `string`               | `''`                                           | Search term for the first render. A persisted one wins.                                               |
| `dateFormats`             | `DataTableDateFormats` | `{display: 'DD/MM/YYYY', value: 'YYYY-MM-DD'}` | dayjs formats for the date filter: what the picker shows, and what reaches the server.                |

#### Column management

| Prop                       | Type                                           | Default    | What it does                                                        |
| -------------------------- | ---------------------------------------------- | ---------- | ------------------------------------------------------------------- |
| `enableColumnOrdering`     | `boolean`                                      | `true`     | Drag a header to reorder. Persisted.                                |
| `enableColumnResizing`     | `boolean`                                      | `false`    | Drag a header edge to resize. Persisted.                            |
| `enableColumnPinning`      | `boolean`                                      | `true`     | Pin columns to the start or end.                                    |
| `enableColumnVisibility`   | `boolean`                                      | `true`     | The Columns menu: show, hide, reorder, freeze, reset. Persisted.    |
| `initialColumnOrder`       | `ColumnOrderState`                             | `[]`       | Order for the first render. A persisted order wins.                 |
| `initialColumnPinning`     | `Partial<ColumnPinningState>` (`{start, end}`) | no default | Pinned columns for the first render. `{left, right}` is deprecated. |
| `initialColumnVisibility`  | `ColumnVisibilityState`                        | `{}`       | Hidden columns for the first render: `{internalId: false}`.         |
| `onColumnOrderChange`      | `(order: ColumnOrderState) => void`            | no default | Notification only. The table already persists it.                   |
| `onColumnVisibilityChange` | `(visibility: ColumnVisibilityState) => void`  | no default | Notification only.                                                  |

#### Selection and actions

| Prop                      | Type                                                            | Default    | What it does                                                                                          |
| ------------------------- | --------------------------------------------------------------- | ---------- | ----------------------------------------------------------------------------------------------------- |
| `enableRowSelection`      | `boolean \| ((row: Row<DataTableFeatures, TData>) => boolean)`  | `false`    | Checkbox column. A predicate makes it per row.                                                        |
| `enableMultiRowSelection` | `boolean`                                                       | `true`     | `false` allows one selected row at a time.                                                            |
| `initialRowSelection`     | `RowSelectionState`                                             | `{}`       | Selected rows on the first render, keyed by row id.                                                   |
| `onRowSelectionChange`    | `(selection: RowSelectionState) => void`                        | no default | The raw `{[rowId]: true}` map.                                                                        |
| `onSelectionChange`       | `(selectedRows: TData[]) => void`                               | no default | The selected row objects.                                                                             |
| `rowActions`              | `readonly RowAction<TData>[]`                                   | no default | Per-row overflow menu in the last column.                                                             |
| `bulkActions`             | `readonly BulkAction<TData>[]`                                  | no default | Buttons over the selection. Needs `enableRowSelection`.                                               |
| `bulkActionsPosition`     | `'inline' \| 'sticky'`                                          | `'inline'` | `'sticky'` floats the bar at the viewport bottom and can offer "Select all N matching". Desktop only. |
| `onBulkActionResult`      | `(action: BulkAction<TData>, result: BulkActionResult) => void` | no default | Called after an action returned a `BulkActionResult`.                                                 |

#### Row events

| Prop               | Type                   | Default    | What it does                                                   |
| ------------------ | ---------------------- | ---------- | -------------------------------------------------------------- |
| `onRowClick`       | `(row: TData) => void` | no default | A row click. On mobile, also sets `cardTapAction` to `'open'`. |
| `onRowDoubleClick` | `(row: TData) => void` | no default | A row double-click.                                            |

#### Row detail

See [Row detail](#row-detail).

| Prop                | Type                                               | Default                              | What it does                                                                               |
| ------------------- | -------------------------------------------------- | ------------------------------------ | ------------------------------------------------------------------------------------------ |
| `renderRowDetail`   | `(row: TData) => ReactNode`                        | no default                           | Turns on the detail panel and renders its body.                                            |
| `rowDetailPosition` | `'right' \| 'bottom'`                              | `'right'`                            | A 480 px column on the right, or the bottom half. Full screen below the breakpoint.        |
| `rowDetailTitle`    | `(row: TData) => ReactNode`                        | the card title cell                  | The panel's heading.                                                                       |
| `rowDetailId`       | `string \| null`                                   | no default (the table keeps its own) | The open row's id. The panel opens, moves or closes whenever it changes; `null` closes it. |
| `rowDetailRow`      | `TData`                                            | no default                           | The record for a `rowDetailId` that is not on the current page.                            |
| `onRowDetailChange` | `(id: string \| null, row: TData \| null) => void` | no default                           | Reports the panel's own moves. Not called for a change `rowDetailId` made.                 |

#### Inline editing

| Prop        | Type                                                     | Default    | What it does                                                                    |
| ----------- | -------------------------------------------------------- | ---------- | ------------------------------------------------------------------------------- |
| `onRowEdit` | `(rowId: string, data: Partial<TData>) => Promise<void>` | no default | Persist an edit. Receives only the changed fields. Reject to stay in edit mode. |

Columns opt in with `enableEditing` and `editConfig`. An edit starts from a custom cell that
calls `useTableEditing().startEdit(row)`.

#### Expanding and grouping

| Prop                | Type                                                | Default    | What it does                                                       |
| ------------------- | --------------------------------------------------- | ---------- | ------------------------------------------------------------------ |
| `enableExpanding`   | `boolean`                                           | `false`    | Expandable rows. Needs `renderExpandedRow`.                        |
| `renderExpandedRow` | `(row: Row<DataTableFeatures, TData>) => ReactNode` | no default | Full-width content under an expanded row. Renders only while open. |
| `expandTrigger`     | `'icon' \| 'row' \| 'both'`                         | `'icon'`   | What opens a row. `'row'` and `'both'` conflict with `onRowClick`. |
| `animateExpansion`  | `boolean`                                           | `true`     | Collapse and expand transition.                                    |
| `enableGrouping`    | `boolean`                                           | `false`    | Group rows under collapsible headers. Client-side only.            |
| `initialGrouping`   | `readonly string[]`                                 | `[]`       | Column ids to group by, outermost first.                           |

#### Export

| Prop                    | Type                                                             | Default    | What it does                                                           |
| ----------------------- | ---------------------------------------------------------------- | ---------- | ---------------------------------------------------------------------- |
| `enableExport`          | `boolean`                                                        | `false`    | Export menu in the toolbar. Writes the rows the table holds.           |
| `exportFormats`         | `readonly ExportFormat[]`                                        | `['csv']`  | `'csv'`, `'xlsx'`, `'json'`. `xlsx` needs the `write-excel-file` peer. |
| `exportFileName`        | `string`                                                         | `'export'` | File name without extension.                                           |
| `enableCsvFormulaGuard` | `boolean`                                                        | `true`     | Prefix `'` to CSV cells that start with `=`, `+`, `-`, `@`, tab or CR. |
| `onExport`              | `(format: ExportFormat, data: TData[]) => void \| Promise<void>` | no default | Replace the built-in writer.                                           |
| `exportRows`            | `(state: ServerTableState) => Promise<readonly TData[]>`         | no default | Fetch every matching row. Adds "All matching" items to the menu.       |
| `exportRowLimit`        | `number`                                                         | `10000`    | Most rows an "All matching" export writes.                             |
| `onExportStart`         | `(format: ExportFormat) => void`                                 | no default | Export began.                                                          |
| `onExportComplete`      | `(format: ExportFormat, success: boolean) => void`               | no default | Export finished, failed or was cancelled.                              |

#### Layout and look

| Prop                  | Type                                                   | Default          | What it does                                                                                                                                                                                 |
| --------------------- | ------------------------------------------------------ | ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `density`             | `'compact' \| 'comfortable' \| 'spacious'`             | `'comfortable'`  | Row height and padding preset. See `DENSITY_CONFIG`. A persisted choice wins.                                                                                                                |
| `enableDensityToggle` | `boolean`                                              | `false`          | Density switch in the toolbar.                                                                                                                                                               |
| `enableDisplayMenu`   | `boolean`                                              | `false`          | Display menu: wrap cells, fullscreen, fit columns to content.                                                                                                                                |
| `stickyHeader`        | `boolean`                                              | `false`          | Header stays while the body scrolls. Needs `maxHeight` or `fillHeight`.                                                                                                                      |
| `maxHeight`           | `number \| string`                                     | no default       | Cap on the scroll container.                                                                                                                                                                 |
| `fillHeight`          | `boolean \| FillHeightOptions`                         | `false`          | Size the scroll container so the table ends at the bottom of the window, in whole rows. Wins over `maxHeight`. Options: `minBodyHeight` (`240`), `wholeRows` (`true`), `bottomOffset` (`0`). |
| `cellOverflow`        | `'ellipsis' \| 'wrap' \| 'truncate'`                   | `'ellipsis'`     | What a cell does with content wider than its column.                                                                                                                                         |
| `headerCase`          | `'capitalize' \| 'uppercase' \| 'lowercase' \| 'none'` | `'capitalize'`   | Casing applied to string headers. `'none'` keeps them verbatim.                                                                                                                              |
| `showToolbar`         | `boolean`                                              | `true`           | Render the toolbar. Hides the controls, not the features.                                                                                                                                    |
| `toolbarContent`      | `ReactNode`                                            | no default       | Your own controls, placed after the search box.                                                                                                                                              |
| `emptyMessage`        | `string`                                               | no default       | Text when there are no rows.                                                                                                                                                                 |
| `containerSx`         | `Record<string, unknown>`                              | no default       | `sx` for the outer container. Layout only.                                                                                                                                                   |
| `getRowSx`            | `(row: TData) => SxProps<Theme> \| undefined`          | no default       | Per-row styling. Use theme tokens.                                                                                                                                                           |
| `labels`              | `Partial<DataTableLabels>`                             | `DEFAULT_LABELS` | String overrides, merged over the English defaults.                                                                                                                                          |
| `slots`               | `DataTableSlots`                                       | no default       | `{confirmDialog}`: your dialog in place of the built-in one, for bulk actions and deleting a view. Closing an unnamed tab keeps the built-in one: it has three buttons.                      |
| `ariaLabel`           | `string`                                               | no default       | Accessible name for the table. Always set it.                                                                                                                                                |

#### Mobile

| Prop                   | Type                                                               | Default                                                          | What it does                                |
| ---------------------- | ------------------------------------------------------------------ | ---------------------------------------------------------------- | ------------------------------------------- |
| `mobileBreakpoint`     | `'xs' \| 'sm' \| 'md'`                                             | `'sm'`                                                           | Below it, the card view replaces the table. |
| `enableMobileCardView` | `boolean`                                                          | `true`                                                           | One card per row below the breakpoint.      |
| `renderMobileCard`     | `(row: TData, actions?: readonly RowAction<TData>[]) => ReactNode` | no default                                                       | Replace the built-in card entirely.         |
| `cardTapAction`        | `'open' \| 'select'`                                               | `'open'` with `onRowClick` or `renderRowDetail`, else `'select'` | What a tap on a built-in card does.         |

### `ConfirmDialog(props: DataTableConfirmProps)`

The dialog the table shows before a bulk action with `confirmMessage`. Usable on its own, and
the reference shape for `slots.confirmDialog`. Needs no table or provider around it.

| Prop           | Type                                             | Default          | What it does                                                                  |
| -------------- | ------------------------------------------------ | ---------------- | ----------------------------------------------------------------------------- |
| `open`         | `boolean`                                        | required         | Shown while true.                                                             |
| `onClose`      | `() => void`                                     | required         | Dismissed.                                                                    |
| `onConfirm`    | `() => void \| Promise<void>`                    | required         | Confirmed. Awaited.                                                           |
| `title`        | `string`                                         | required         | Dialog title.                                                                 |
| `message`      | `string`                                         | required         | Dialog body.                                                                  |
| `confirmLabel` | `string`                                         | `labels.confirm` | Confirm button text. The surrounding table's `labels`, else `DEFAULT_LABELS`. |
| `cancelLabel`  | `string`                                         | `labels.cancel`  | Cancel button text. Same fallback.                                            |
| `confirmColor` | `'primary' \| 'error' \| 'warning' \| 'success'` | `'primary'`      | Confirm button colour, from the theme palette.                                |
| `isLoading`    | `boolean`                                        | `false`          | The action is running.                                                        |

A replacement must call `onConfirm` and `onClose`, await `onConfirm`, and stay closed while
`open` is false.

## Column definition: `DataTableColumnDef<TData, TValue>`

react-table 9's `ColumnDef<DataTableFeatures, TData, TValue>` with `id` made required and
`header` narrowed, plus the table's own options.

| Option                       | Type                                                                | Default    | What it does                                                                            |
| ---------------------------- | ------------------------------------------------------------------- | ---------- | --------------------------------------------------------------------------------------- |
| `id`                         | `string`                                                            | required   | Key for persisted state, filters and the server sort field. Match the API's field name. |
| `header`                     | `string \| (ctx: HeaderContext) => ReactNode`                       | required   | Header. A string is cased by the table's `headerCase`.                                  |
| `accessorKey`                | `keyof TData`                                                       | no default | Field to read. Use this or `accessorFn`.                                                |
| `accessorFn`                 | `(row: TData, index: number) => TValue`                             | no default | Computed value. Feeds sorting, filtering and export.                                    |
| `cell`                       | `(ctx: CellContext<DataTableFeatures, TData, TValue>) => ReactNode` | no default | Render the cell. Export writes the text it shows.                                       |
| `footer`                     | `string \| (ctx: HeaderContext) => ReactNode`                       | no default | Footer content.                                                                         |
| `sortFn`                     | registered name or function                                         | auto       | react-table 9's sort option.                                                            |
| `sortingFn`                  | same as `sortFn`                                                    | no default | Deprecated 1.x name for `sortFn`. Removed in 3.0.                                       |
| `hidden`                     | `boolean`                                                           | no default | Hidden until shown from the Columns menu. A default, not a saved choice.                |
| `enableHiding`               | `boolean`                                                           | `true`     | Can be hidden from the Columns menu.                                                    |
| `sticky`                     | `'left' \| 'right'`                                                 | no default | Pinning position.                                                                       |
| `align`                      | `'left' \| 'center' \| 'right'`                                     | no default | Text alignment.                                                                         |
| `truncate`                   | `boolean`                                                           | no default | Truncate with an ellipsis.                                                              |
| `maxWidth`                   | `number`                                                            | no default | Max width for truncation.                                                               |
| `overflow`                   | `'ellipsis' \| 'wrap' \| 'truncate'`                                | no default | Per-column override of `cellOverflow`.                                                  |
| `enableExport`               | `boolean`                                                           | `true`     | `false` keeps the column out of CSV and Excel files.                                    |
| `enableSorting`              | `boolean`                                                           | no default | Per-column sorting switch.                                                              |
| `sortDescFirst`              | `boolean`                                                           | no default | First click sorts descending.                                                           |
| `enableFiltering`            | `boolean`                                                           | no default | `false` leaves the column out of the filter panel.                                      |
| `filterConfig`               | `ColumnFilterConfig<TData>`                                         | no default | Which control, and what it offers.                                                      |
| `enableResizing`             | `boolean`                                                           | no default | Per-column resizing switch.                                                             |
| `size`, `minSize`, `maxSize` | `number`                                                            | no default | Width and its bounds.                                                                   |
| `enableGrouping`             | `boolean`                                                           | no default | Can be grouped by.                                                                      |
| `showInMobileCard`           | `boolean`                                                           | no default | Show in the card view.                                                                  |
| `mobileLabel`                | `string`                                                            | no default | Shorter label for the card.                                                             |
| `mobileOrder`                | `number`                                                            | no default | Position in the card. The lowest is the title.                                          |
| `mobileContentLayout`        | `'inline' \| 'stacked'`                                             | `'inline'` | Label and value side by side, or value on its own line.                                 |
| `mobileOverflow`             | `'wrap' \| 'ellipsis'`                                              | `'wrap'`   | Card content overflow.                                                                  |
| `enableEditing`              | `boolean`                                                           | no default | Editable in place.                                                                      |
| `editConfig`                 | `ColumnEditConfig<TData>`                                           | no default | The edit control.                                                                       |

`meta` is react-table's own `ColumnMeta`, which this package does not augment. The table reads
four keys from it at runtime and ignores any of the wrong type:

| `meta` key        | Type                           | What it does                                       |
| ----------------- | ------------------------------ | -------------------------------------------------- |
| `label`           | `string`                       | Column heading in CSV and Excel files.             |
| `group`           | `string`                       | Heading the column sits under in the Columns menu. |
| `aggregate`       | `Aggregate`                    | Footer total for the column.                       |
| `formatAggregate` | `(value: number) => ReactNode` | Formats that total, a currency for example.        |

### `ColumnFilterConfig<TData>`

| Option         | Type                                             | What it does                                                                   |
| -------------- | ------------------------------------------------ | ------------------------------------------------------------------------------ |
| `type`         | `FilterType`                                     | `'text' \| 'number' \| 'select' \| 'date' \| 'boolean' \| 'custom'`. Required. |
| `operators`    | `readonly FilterOperator[]`                      | Operators offered.                                                             |
| `operator`     | `FilterOperator`                                 | The operator `useServerSidePagination` sends, in place of the derived one.     |
| `options`      | `readonly FilterOption[]`                        | `{label, value}` choices for `select`.                                         |
| `placeholder`  | `string`                                         | Input placeholder.                                                             |
| `min`, `max`   | `number`                                         | Bounds for a number filter. Values outside are clamped.                        |
| `renderFilter` | `(props: CustomFilterProps<TData>) => ReactNode` | The control for `type: 'custom'`. Gets `{column, value, onChange}`.            |

`FilterOperator` is `'equals' | 'in' | 'notEquals' | 'contains' | 'startsWith' | 'endsWith' |
'greaterThan' | 'lessThan' | 'between' | 'isEmpty' | 'isNotEmpty'`.

### `ColumnEditConfig<TData>`

| Option       | Type                                                  | What it does                                                                             |
| ------------ | ----------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `type`       | `EditFieldType`                                       | Same set as `FilterType`. Required.                                                      |
| `options`    | `readonly FilterOption[]`                             | Choices for `select`.                                                                    |
| `validate`   | `(value: unknown, row: TData) => string \| undefined` | Return an error message, or `undefined`.                                                 |
| `renderEdit` | `(props: EditCellProps<TData>) => ReactNode`          | Custom editor. Gets `row`, `column`, `value`, `onChange`, `onSave`, `onCancel`, `error`. |
| `disabled`   | `boolean \| ((row: TData) => boolean)`                | Not editable, always or per row.                                                         |

## Actions

### `RowAction<TData>`

| Field            | Type                                                               | What it does                                                                                                       |
| ---------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| `id`             | `string`                                                           | Stable identity. Required.                                                                                         |
| `label`          | `string`                                                           | Menu text and accessible name. Required.                                                                           |
| `onClick`        | `(row: TData, context: RowActionContext) => void \| Promise<void>` | Required. Not awaited: an async handler owns its errors.                                                           |
| `icon`           | `ReactNode`                                                        | Leading icon. Deep-path import.                                                                                    |
| `disabled`       | `boolean \| ((row: TData) => boolean)`                             | Greyed out, still visible.                                                                                         |
| `disabledReason` | `string \| ((row: TData) => string \| undefined)`                  | Why it is disabled: shown under the label and read as its description. Keyboard focus then reaches disabled items. |
| `hidden`         | `boolean \| ((row: TData) => boolean)`                             | Removed from the menu.                                                                                             |
| `color`          | MUI palette name or `'inherit'`                                    | `'error'` for destructive items.                                                                                   |
| `divider`        | `boolean`                                                          | Divider above the item.                                                                                            |

`RowActionContext` is `{openRowDetail: () => void}`: it opens the detail panel on the action's
row, and does nothing without `renderRowDetail`. A handler that takes only the row can ignore it.

### `BulkAction<TData>`

| Field            | Type                                                                                    | What it does                                                                |
| ---------------- | --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `id`             | `string`                                                                                | Stable identity. Required.                                                  |
| `label`          | `string`                                                                                | Button text. Required.                                                      |
| `onClick`        | `(rows: TData[], context: BulkActionContext) => void \| BulkActionResult \| Promise<…>` | Required. Return the promise to keep the buttons disabled until it settles. |
| `icon`           | `ReactNode`                                                                             | Leading icon. Deep-path import.                                             |
| `disabled`       | `boolean \| ((rows: TData[]) => boolean)`                                               | Disable from the selection.                                                 |
| `confirmMessage` | `string \| ((count: number) => string)`                                                 | Ask first, through the confirm dialog.                                      |
| `color`          | MUI palette name or `'inherit'`                                                         | `'error'` for destructive ones.                                             |

- Returning nothing clears the selection. A rejection is logged and keeps it.
- `BulkActionResult` is `{succeeded: readonly string[]; failed: readonly string[]}`, by row id.
  The failed rows stay selected and the bar reports both counts.
- `BulkActionContext` is `{allMatching: boolean; state: ServerTableState}`. With
  `allMatching: true` the rows are still only the page, so act on `state`'s filters.

## Hooks

### `useTableServerState(tableId, options?)`

Seeds a page's query params from the table's persisted entry, so the first request is already
at the persisted page size.

| Option          | Type                                   | Default             |
| --------------- | -------------------------------------- | ------------------- |
| `pageSize`      | `number`                               | `DEFAULT_PAGE_SIZE` |
| `sorting`       | `SortingState`                         | `[]`                |
| `columnFilters` | `ColumnFiltersState`                   | `[]`                |
| `globalFilter`  | `string`                               | `''`                |
| `search`        | `URLSearchParams`                      | none                |
| `columns`       | `readonly DataTableColumnDef<TData>[]` | none                |
| `views`         | `boolean`                              | `false`             |

With `views`, the seed starts from the tab the table will open on, as `getInitialServerState`
does. With `search` and `columns`, the seed reads the URL the way a table with `urlState` does, so
the first request matches the table's mount emit. `search` without `columns` is ignored, with a
warning in development. With `views`, pass `columns` as well: a saved view's sort or filter on a
column the table no longer has is then dropped, as the table drops it.

Returns `{serverState: ServerTableState, onServerStateChange}`. `onServerStateChange` is
stable. The options are read once, at mount. Give the table the same defaults, since its mount
emit carries its own.

### `getInitialServerState(tableId, defaults, options?)`

`(tableId: string | undefined, defaults: Partial<ServerTableState>, options?: {search?, columns?, views?}) => ServerTableState`.
The synchronous version of the hook's seeding, for a router loader or anywhere outside React.
A slice missing from `defaults` starts empty, at page 1 of `DEFAULT_PAGE_SIZE`. Without a URL,
it returns the defaults when `tableId` is undefined, nothing is stored, or the entry does not
parse. With `search` and `columns`, a search holding any of the table's keys decides every
slice, as it does for the table.

With `views: true` and no URL deciding, the seed comes from the tab the table opens on: the
local store's default view, then the tab last in front on this device, then the stored entry,
always at page 1. A remote `viewStore` cannot be read here, so its default view is not seen and
the first query on a new device may differ from the one the table settles on.

It reads the built-in local store's default even when the table has a `viewStore`, which that
table never writes: the default it finds is none, or one left from before the app moved to a
remote store. With a remote `viewStore`, pass `views: false` here (and to
`useTableServerState`), or seed from your server's default view yourself.

### `useBrowserUrlState()`

`() => DataTableUrlState`. The built-in adapter, over `window.history` and `popstate`, for an
app where no router owns the URL. Writes keep the path, the hash and `history.state`. Safe in a
server render: there, and during hydration, it returns an adapter that reads nothing and writes
nothing; the live one arrives after hydration and the table applies the URL then.

### `useInlineEdit({onSave, onError?, onSuccess?})`

Standalone row-edit state, with no React Query.

| Option      | Type                                                     | What it does                                     |
| ----------- | -------------------------------------------------------- | ------------------------------------------------ |
| `onSave`    | `(rowId: string, data: Partial<TData>) => Promise<void>` | Persist. Gets the changed fields only. Required. |
| `onError`   | `(error: Error, rowId: string) => void`                  | Save rejected.                                   |
| `onSuccess` | `(rowId: string) => void`                                | Save resolved.                                   |

Returns `editingRowId`, `editingData`, `isEditing(rowId)`, `isSaving`, `error`,
`startEdit(row)`, `cancelEdit()`, `updateField(field, value)`, `saveEdit()` and `clearError()`.

### Context hooks

For a custom cell, filter or expanded row rendered inside a `DataTable`. Each throws when
called outside one.

| Hook                       | Returns                                                                                                                                                                                |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `useTableCore()`           | `{table, isMobile, dataVersion?, columnsVersion?}`                                                                                                                                     |
| `useDataTable()`           | The react-table 9 `table`, typed `ReactTable<DataTableFeatures, TData>`                                                                                                                |
| `useTableUI()`             | `density`, `setDensity` and the state slices: `rowSelection`, `pagination`, `columnSizing`, `columnVisibility`, `columnOrder`, `columnPinning` (`{start, end}`), `sorting`, `expanded` |
| `useTableDensity()`        | `{density, setDensity}`                                                                                                                                                                |
| `useTableMobile()`         | `boolean`, whether the viewport is below `mobileBreakpoint`                                                                                                                            |
| `useTableEditing()`        | The editing slice: `editingRowId`, `editingData`, `isEditing`, `startEdit`, `cancelEdit`, `saveEdit`, `updateEditField`, `isSaving`, `editError`                                       |
| `useTableEditingContext()` | The same editing slice                                                                                                                                                                 |
| `useDataTableContext()`    | `DataTableContextValue`: core, UI and editing combined                                                                                                                                 |

## Server entry: `@vt-labs/datatable/server`

### `useServerSidePagination<TData>(options)`

Owns the server state, debounces the search, builds the params and runs the query through
React Query. Needs a `QueryClientProvider`.

| Option                | Type                                             | Default             | What it does                                                                   |
| --------------------- | ------------------------------------------------ | ------------------- | ------------------------------------------------------------------------------ |
| `queryKey`            | `readonly unknown[]`                             | required            | Base key. The params are appended.                                             |
| `queryFn`             | `(params) => Promise<ServerSideResponse<TData>>` | required            | Gets `transformParams`' output, or raw `ServerSideParams`.                     |
| `initialPageSize`     | `number`                                         | `DEFAULT_PAGE_SIZE` |                                                                                |
| `initialPageIndex`    | `number`                                         | `0`                 |                                                                                |
| `initialSorting`      | `SortingState`                                   | `[]`                |                                                                                |
| `initialFilters`      | `ColumnFiltersState`                             | `[]`                |                                                                                |
| `initialGlobalFilter` | `string`                                         | `''`                |                                                                                |
| `columns`             | `{id, filterConfig?}[]`                          | no default          | Lets each filter go out with its control's operator. Pass the table's columns. |
| `transformers`        | `ServerSideTransformers<TData>`                  | no default          | `transformParams` and `transformResponse`, to fit your API.                    |
| `enabled`             | `boolean`                                        | `true`              | Passed to React Query.                                                         |
| `staleTime`           | `number`                                         | `30000`             | Passed to React Query, in ms.                                                  |
| `debounceMs`          | `number`                                         | `300`               | Search debounce.                                                               |

Returns `data`, `totalRows`, `totalPages`, `isLoading`, `isFetching`, `isError`, `error`,
`pagination`, `sorting`, `columnFilters`, `globalFilter`, the setters `setPagination`,
`setSorting`, `setColumnFilters` and `setGlobalFilter`, `onServerStateChange` (pass it to the
table), `resetFilters` and `refetch`.

### Server types

- `ServerSideParams`: `{page, pageSize, sortBy?, sortOrder?, multiSort?, globalFilter?,
  filters?}`. `page` is 1-indexed. Each filter is `{field, operator, value}`.
- `ServerSideResponse<TData>`: `{data: TData[]; meta: {total, page, limit, totalPages,
  hasNextPage, hasPreviousPage}}`.
- `ServerSideTransformers<TData>`: `{transformParams?, transformResponse?}`.

## URL state

`urlState` takes an adapter. The table imports no router.

```ts
interface DataTableUrlState {
  read(): URLSearchParams;
  write(params: URLSearchParams, options: {readonly replace: boolean}): void;
  subscribe?(listener: () => void): () => void;
}
```

- `read()` is called on mount, when `subscribe` reports a change, and when the adapter's
  identity changes.
- `write()` gets the whole search string: what `read()` returned, with the table's keys
  replaced. Other params pass through untouched.
- `subscribe` is optional. Without it the table hears about back and forward only through a
  new adapter object, which is how hook-based routers work anyway.

| Slice           | Key           | Example                 | Left out when                  |
| --------------- | ------------- | ----------------------- | ------------------------------ |
| Global search   | `q`           | `q=acme`                | empty                          |
| Sort            | `sort`        | `sort=-created,name`    | equal to the default sort      |
| Page            | `page`        | `page=2` (1-based)      | page 1                         |
| Page size       | `size`        | `size=50`               | equal to the default page size |
| A column filter | the column id | `status=pending,failed` | no filter on that column       |

Filters are written by `filterConfig.type`: `text` as the string, `select` comma-joined (`,`
and `\` escaped), `boolean` as `true`/`false`, `number` as `10` or `10..50`, `date` as
`2026-11-30` or `2026-11-01..2026-11-30`, `custom` as JSON. A value over 200 characters, or a
`custom` value that is not JSON, is written as `~`: set, but kept on this device.

A URL holding any of the table's keys decides every slice on load, so a missing key means its
default. Otherwise the stored entry and then the defaults decide. Column layout, density and
wrap never come from the URL. A filter, sort or page change pushes a history entry; a search
change and the mount normalisation replace; back and forward write nothing.

| Export                                 | What it is                                                                      |
| -------------------------------------- | ------------------------------------------------------------------------------- |
| `serializeTableSearch(state, options)` | State to params, the table's own keys only. Pure.                               |
| `parseTableSearch(params, options)`    | Params to `ParsedTableSearch`. Never throws; unreadable keys land in `ignored`. |
| `TableSearchOptions<TData>`            | `{columns, defaults?: {sorting?, pageSize?}}`                                   |
| `ParsedTableSearch`                    | `{state: Partial<ServerTableState>, keptLocal, ignored}`                        |

`ignored` is a list of `{key, reason}`. `key` is the param that was skipped. `reason` is an
English sentence for a log line, and its wording may change in any release, so do not match on it.

The URL format is a public contract, because bookmarks and shared links hold it: the keys `q`,
`sort`, `page` and `size`, column ids as filter keys, the filter encodings above, and the `~`
marker. Changing any of them breaks saved links, so it ships only in a major release. Renaming
a column id changes its key, so treat that as a breaking change in your app.

## Saved views

With `views` and a `tableId`, the table shows its views as tabs above the toolbar, Chrome-like:
"+" opens an unnamed tab, a double-click renames, a right-click, a long press or the "View
options" button opens the tab menu (rename, duplicate, set as default, reset, move left and
right, close, delete), and a "Saved views" menu lists every view with a search. Every change
lands in the tab in front. A named view reaches the store 800 ms after the last change; an
unnamed tab stays on this device and never reaches the store. Without `tableId`, `views` is
ignored, with a warning in development.

`views` and `tableId` are read once, on mount. Changing either later does not turn the tabs on
or off or move them to another id; give the table a React `key` to remount it instead. A
`viewStore` is read when the table calls it, so one written inline is fine, but it is listed
only on mount.

```ts
interface SavedViewState {
  readonly version: 1;
  readonly sorting: SortingState;
  readonly columnFilters: ColumnFiltersState;
  readonly globalFilter: string;
  readonly pageSize: number;
  // Layout as preferences: only what differs from the column defaults.
  readonly columnOrder?: ColumnOrderState;
  readonly columnVisibility?: ColumnVisibilityState;
  readonly columnSizing?: Record<string, number>;
  readonly columnPinning?: ColumnPinningState;
}

interface SavedView {
  readonly id: string;
  readonly name: string;
  readonly isDefault: boolean;
  readonly state: SavedViewState;
}

interface DataTableViewStore {
  list(tableId: string): Promise<SavedView[]>;
  save(tableId: string, view: SavedView): Promise<SavedView>;
  remove(tableId: string, viewId: string): Promise<void>;
}
```

- `SavedViewState` is plain JSON, safe to store as it is. It never holds the page or the
  selection. Density, cell wrap and grouping stay device-wide, in the `tableId` entry.
- `SavedViewState` is a persisted contract. It carries TanStack Table's `SortingState`,
  `ColumnFiltersState` and `ColumnPinningState` as they are, so if TanStack changes one of those
  shapes, views already stored need a migration keyed on `version`.
- `save` creates or updates by `id`. Resolve with the stored view: when its `id` differs (a
  backend that assigns ids), the table adopts it.
- At most one view is the default. When the user changes the default, the table saves both
  the new and the old default, so a backend store does not have to clear the flag itself. The
  built-in local store also clears it on every other view when a view is saved as the default.
- A rejected `save` turns the indicator into "Not saved, retry". A rejected `remove` keeps the
  tab and says so in the delete dialog. A rejected `list` keeps the tabs this device had, with
  a warning in development.
- On load the table opens, in order: the open tab matching the URL (or a new unnamed tab
  holding it), the default view, the tab last in front on this device, then a first unnamed tab
  seeded from the stored entry. A remote store's default arrives with `list()`, after the first
  render; it replaces the first tab only on a new device where the user has not changed
  anything yet.
- A view brought to the front lands at page 1 with the selection cleared. With `urlState`, a
  tab switch replaces the URL rather than pushing an entry.

The tabs open on a device are kept in `localStorage` under `getViewsStorageKey(tableId)`
(`dataTableViews_<tableId>`), and the built-in store keeps the views under
`getSavedViewsStorageKey(tableId)` (`dataTableSavedViews_<tableId>`). Both hold search text.
`clearTableStorage(tableId)` removes them with the state entry; see [Storage](#storage).

## Row detail

With `renderRowDetail`, the table opens a row in a panel (an MUI `Drawer`) beside the list.
A row click opens it when `onRowClick` is not set; with both, `onRowClick` keeps the click and
a row action opens the panel through `context.openRowDetail()`. A card tap opens it too.

- The heading is `rowDetailTitle(row)`, or the row's card title cell. Under it, "3 of 120"
  counts across every page: `totalRows` in server mode, the filtered rows otherwise.
- J or the down arrow steps to the next row, K or the up arrow to the previous one, and so do
  the two arrow buttons. A key typed into a field inside the panel stays the field's.
- Past the last row of a page, the table turns the page and opens its first row; in server
  mode it shows progress until that page's rows arrive. An empty or failed page, or none after
  10 seconds, stops the step and keeps the panel on the last row.
- The open row is marked with `aria-current` and scrolled into view. Escape or the close
  button closes the panel and returns focus to the row it was on, or to the table when a
  refetch has dropped that row.
- A change to the filters, search, sort or the view in front closes the panel and puts focus
  on the table: the row may not be on the page any more.

### Controlled row detail

Pass `rowDetailId` to keep the open row in the app's state, such as a route param, so a link
opens the panel. The table still steps, counts, moves focus and closes on a filter change, and
reports each of those moves through `onRowDetailChange(id, row)`, with `null, null` on close.
It does not report a change the app made through `rowDetailId`, so writing the id back causes
no loop. Without `rowDetailId` the panel keeps its own state, and `onRowDetailChange` still
reports its moves.

- An id on the current page opens that row, with its place in the count.
- An id not on the page opens on `rowDetailRow` when the app passes the record, fetched by id.
  The count shows "- of 120" and the step buttons are off, since the row's place in the list is
  not known. A click on a row of the page opens it with its place. Without `rowDetailRow`, the panel
  waits and opens as soon as a row with that id, or the record, arrives.
- A filter, search, sort or view change closes the panel and reports `null`; the app clears
  its param in that callback.

## Host-held page

Pass `pageIndex` when the page has to live outside the table: a filter of the host's own
that must send the list back to page one, or a page number kept in the host's state. The
table follows `pageIndex` whenever it changes, and reports each move of its own pager, and
its own reset to page one on a search or filter change, through `onPageIndexChange`. It does
not report a change `pageIndex` made, so writing the index back causes no loop.

- `pageIndex` is zero-based. A value that is not a whole number of 0 or more is ignored.
- On mount it wins over the URL, a saved view and the stored entry.
- A change to `pageIndex` reaches `onServerStateChange` as one emit, with the new page.
- Without `pageIndex` the table keeps its own page, and `onPageIndexChange` still reports it.

## Storage

Every `localStorage` key the table writes is named by one of these, so an app can migrate or
clear them without spelling the strings out.

| Export                                      | What it is                                                                                     |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `DEFAULT_STORAGE_PREFIX`                    | `'dataTableState_'`                                                                            |
| `getTableStateStorageKey(tableId, prefix?)` | `(tableId: string, prefix?: string) => string`. The state entry: `prefix + tableId`.           |
| `getViewsStorageKey(tableId)`               | `(tableId: string) => string`. The tabs open on this device: `'dataTableViews_' + tableId`.    |
| `getSavedViewsStorageKey(tableId)`          | `(tableId: string) => string`. The built-in store's views: `'dataTableSavedViews_' + tableId`. |
| `clearTableStorage(tableId)`                | `(tableId: string) => void`. Removes all three keys for the id. Never throws.                  |

`clearTableStorage` is for a browser shared by several users: call it for each `tableId` when a
different user signs in, so the last one's searches, filters and views are gone. A mounted
table writes its entry again as it changes and when it unmounts, so call it while no table with
that id is mounted. Views kept by a `viewStore` are on your backend and are not touched.

## Strings

`DEFAULT_LABELS` holds every English string the table renders. `DataTableLabels` is its type.
Most keys are strings. These are functions:

`activeFilters(count)`, `filterChip(column, operator, value)`, `filterOperator(operator)`,
`filterRange(from, to)`, `filterSearch(term)`, `removeFilter(chip)`, `pinColumnLabel(column)`,
`unpinColumnLabel(column)`, `reorderColumn(column, position, total)`, `hiddenCount(count)`,
`sortBy(column, action)`, `sortedBy(column, desc)`, `exportCurrentPage(count)`,
`exportAllMatching(count)`, `exportCurrentPageOnly(count)`,
`exportRowLimitReached(count, limit)`, `selectRow(id)`, `bulkResult(succeeded, failed)`,
`selectAllMatching(count)`, `allMatchingSelected(count)`, `pageOf(current, total)`,
`totalRows(count)`, `rowsDisplayed(from, to, count)`, `duplicateViewName(name)`,
`closeUnnamedTitle(name)`, `deleteViewTitle(name)`, `rowDetailIndex(index, total)`.

## Constants

| Export                      | Value                                                                                                                              |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `DEFAULT_PAGE_SIZE`         | `50`                                                                                                                               |
| `DEFAULT_PAGE_SIZE_OPTIONS` | `[10, 25, 50, 100]`                                                                                                                |
| `DEFAULT_HEADER_CASE`       | `'capitalize'`                                                                                                                     |
| `DENSITY_CONFIG`            | `compact` 36px, `'4px 8px'`, `0.75rem`; `comfortable` 52px, `'10px 14px'`, `0.8125rem`; `spacious` 64px, `'14px 18px'`, `0.875rem` |
| `VIRTUALIZATION_THRESHOLD`  | `100`. Exported, but virtualization is not wired in this version.                                                                  |

## Other types

| Type                                     | What it is                                                                                                     |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `RowData`                                | `{readonly id: string \| number; readonly [key: string]: unknown}`. Every `TData` extends it.                  |
| `ServerTableState`                       | `{pagination, sorting, columnFilters, globalFilter}`                                                           |
| `DataTableUrlState`                      | The `urlState` adapter: `{read, write, subscribe?}`. See [URL state](#url-state).                              |
| `DataTableViewStore`                     | The `viewStore` adapter: `{list, save, remove}`. See [Saved views](#saved-views).                              |
| `SavedView`, `SavedViewState`            | A stored view and what it holds. See [Saved views](#saved-views).                                              |
| `RowActionContext`                       | A row action's second argument: `{openRowDetail}`. See [`RowAction`](#rowactiontdata).                         |
| `DataTableFeatures`                      | The react-table 9 feature set. First type argument of `Row`, `Column`, `Cell`, `CellContext`, `HeaderContext`. |
| `Aggregate`                              | `'sum' \| 'avg' \| 'count' \| 'min' \| 'max' \| 'median' \| 'distinct'` or `(values) => number \| null`        |
| `FillHeightOptions`                      | `{minBodyHeight?, wholeRows?, bottomOffset?}`, the object form of `fillHeight`                                 |
| `TableDensity`                           | `'compact' \| 'comfortable' \| 'spacious'`                                                                     |
| `HeaderCase`                             | `'capitalize' \| 'uppercase' \| 'lowercase' \| 'none'`                                                         |
| `ExportFormat`                           | `'csv' \| 'xlsx' \| 'json'`                                                                                    |
| `MobileContentLayout`, `MobileOverflow`  | Card layout options, see the column table                                                                      |
| `FilterOption`                           | `{label: string; value: string \| number \| boolean}`                                                          |
| `CustomFilterProps<TData>`               | `{column, value, onChange}`                                                                                    |
| `FilterComponentProps<TData>`            | `{column, table}`                                                                                              |
| `EditCellProps<TData>`                   | Props of a `renderEdit` editor                                                                                 |
| `DataTableSlots`                         | `{confirmDialog?: ComponentType<DataTableConfirmProps>}`                                                       |
| `DataTableDateFormats`                   | `{display?: string; value?: string}`                                                                           |
| `DensityConfig`                          | `{rowHeight, cellPadding, fontSize}`                                                                           |
| `RowEventHandlers`, `TableEventHandlers` | The event props of `DataTableProps`, grouped                                                                   |
| `DataTableContextValue<TData>`           | What `useDataTableContext()` returns                                                                           |
