/**
 * Every type the package exports.
 *
 * Read {@link DataTableProps} first: it is the whole API surface of the component, grouped
 * by feature, and each group is opt-in. The four props that matter most in this package's
 * intended use are `manualPagination`, `totalRows`, `onServerStateChange` and `tableId`,
 * because they are what make the table server-driven and keep it that way across a
 * navigation.
 *
 * The table is designed server-first: it owns pagination, sorting, filter and search state,
 * persists that state per `tableId`, and reports it as one {@link ServerTableState} for the
 * page to turn into query params. Client-side mode is the same component with the manual
 * flags off, holding the whole dataset.
 */
import type {SxProps, Theme} from '@mui/material';
import type {
  Cell,
  CellContext,
  Column,
  ColumnDef,
  ColumnFiltersState,
  ColumnOrderState,
  ColumnPinningState,
  HeaderContext,
  PaginationState,
  ReactTable,
  Row,
  RowSelectionState,
  SortFnOption,
  SortingState,
  Table,
  ColumnVisibilityState,
} from '@tanstack/react-table';
import type {ComponentType, ReactNode} from 'react';

import type {DataTableFeatures} from './core/features';
import type {DataTableLabels} from './i18n';

// ============================================================================
// BASE TYPES
// ============================================================================

/**
 * What a row has to look like: an `id`, plus anything else.
 *
 * The `id` is how selection, expansion and edit state stay attached to a row across a
 * refetch. If the record's identity lives under another name, keep `id` and map it, or pass
 * `getRowId`.
 *
 * The index signature is what makes an interface assignable here, so a domain type usually
 * needs one to satisfy the constraint:
 *
 * @example
 * ```ts
 * interface Order {
 *   id: string;
 *   reference: string;
 *   total: number;
 *   readonly [key: string]: unknown; // required to satisfy RowData
 * }
 * ```
 */
export type RowData = {readonly id: string | number; readonly [key: string]: unknown};

/** Table density options */
export type TableDensity = 'comfortable' | 'compact' | 'spacious';

/** Cell overflow behavior options */
export type CellOverflowMode = 'ellipsis' | 'wrap' | 'truncate';

/**
 * Letter casing applied to column headers.
 * `none` renders the header string exactly as it was passed.
 */
export type HeaderCase = 'capitalize' | 'uppercase' | 'lowercase' | 'none';

/**
 * How a column's footer total is worked out, set as `meta: {aggregate: 'sum'}` on the
 * column. The table then adds a footer row of totals, computed over every row the filters
 * keep, not just the page on screen.
 *
 * The named ones read finite numbers and skip everything else, so a `null` amount is left
 * out of `avg` rather than counted as zero. `count` and `distinct` count every value that
 * is not `null` or `undefined`. `median` of an even number of values is the mean of the
 * middle two. With no rows, every one of them gives `null`, which shows as an empty cell.
 * A function gets the raw values and returns the total, or `null` for none.
 *
 * Give the column `meta: {formatAggregate: (value) => …}` to show the total as something
 * other than a plain locale number, a currency for example.
 *
 * In server mode the table never computes: see {@link DataTableProps.aggregates}.
 */
export type Aggregate =
  | 'sum'
  | 'avg'
  | 'count'
  | 'min'
  | 'max'
  | 'median'
  | 'distinct'
  | ((values: readonly unknown[]) => number | null);

/** Default header casing for every DataTable. */
export const DEFAULT_HEADER_CASE: HeaderCase = 'capitalize';

/** Export format options */
export type ExportFormat = 'csv' | 'xlsx' | 'json';

/** How row expansion is triggered */
export type ExpandTrigger = 'icon' | 'row' | 'both';

/** Mobile card content layout for non-primary columns */
export type MobileContentLayout = 'inline' | 'stacked';

/** Mobile card overflow behavior for content */
export type MobileOverflow = 'wrap' | 'ellipsis';

/** Filter types for columns */
export type FilterType = 'text' | 'number' | 'select' | 'date' | 'boolean' | 'custom';

/** Filter operator types */
export type FilterOperator =
  | 'equals'
  | 'in'
  | 'notEquals'
  | 'contains'
  | 'startsWith'
  | 'endsWith'
  | 'greaterThan'
  | 'lessThan'
  | 'between'
  | 'isEmpty'
  | 'isNotEmpty';

// ============================================================================
// FILTER TYPES
// ============================================================================

/** Option type for select filters */
export interface FilterOption {
  readonly label: string;
  readonly value: string | number | boolean;
}

/** Column filter configuration */
export interface ColumnFilterConfig<TData extends RowData = RowData> {
  readonly type: FilterType;
  readonly operators?: readonly FilterOperator[];
  /**
   * The comparison `useServerSidePagination` sends for this column, in place of the one it
   * derives from `type`: `contains` for text, `equals` for a dropdown or a yes/no (`in` when
   * the value is a list), `between` for a number or date range and `equals` for a single
   * number or day. Set it when the server wants something else, such as `startsWith` for a
   * reference number.
   *
   * Only the request is affected. A table that filters its own rows ignores it.
   */
  readonly operator?: FilterOperator;
  readonly options?: readonly FilterOption[];
  readonly placeholder?: string;
  /**
   * The lowest number a number filter asks for. One typed below it is filtered as `min`,
   * and the box shows `min` once it is left. A `min` of zero or more also keeps a minus
   * sign from being typed.
   */
  readonly min?: number;
  /**
   * The highest number a number filter asks for. One typed above it is filtered as `max`,
   * and the box shows `max` once it is left.
   */
  readonly max?: number;
  readonly renderFilter?: (props: CustomFilterProps<TData>) => ReactNode;
}

/** Custom filter props for custom renderers */
export interface CustomFilterProps<TData extends RowData = RowData> {
  readonly column: Column<DataTableFeatures, TData>;
  readonly value: unknown;
  readonly onChange: (value: unknown) => void;
}

// ============================================================================
// EDITING TYPES
// ============================================================================

/** Edit field type */
export type EditFieldType = 'text' | 'number' | 'select' | 'date' | 'boolean' | 'custom';

/** Edit configuration for a column */
export interface ColumnEditConfig<TData extends RowData = RowData> {
  readonly type: EditFieldType;
  readonly options?: readonly FilterOption[];
  readonly validate?: (value: unknown, row: TData) => string | undefined;
  readonly renderEdit?: (props: EditCellProps<TData>) => ReactNode;
  readonly disabled?: boolean | ((row: TData) => boolean);
}

/** Edit cell props for custom edit renderers */
export interface EditCellProps<TData extends RowData> {
  readonly row: Row<DataTableFeatures, TData>;
  readonly column: Column<DataTableFeatures, TData>;
  readonly value: unknown;
  readonly onChange: (value: unknown) => void;
  readonly onSave: () => void;
  readonly onCancel: () => void;
  readonly error?: string;
}

// ============================================================================
// COLUMN DEFINITION
// ============================================================================

/**
 * A column. TanStack's `ColumnDef` plus everything this table adds (filtering, alignment,
 * mobile placement, inline editing, per-column overflow).
 *
 * `id` is required, unlike in TanStack, because the id is what the persisted state,
 * the filters and the server params are keyed by. Keep it equal to the field name the API
 * sorts and filters by, and sorting works with no mapping layer.
 *
 * @example
 * ```tsx
 * const columns: DataTableColumnDef<Order>[] = [
 *   {id: 'reference', accessorKey: 'reference', header: 'Reference', size: 120},
 *   {
 *     id: 'status',
 *     accessorKey: 'status',
 *     header: 'Status',
 *     enableFiltering: true,
 *     filterConfig: {type: 'select', options: STATUS_OPTIONS},
 *     cell: ({row}) => <StatusChip status={row.original.status} />,
 *   },
 *   {
 *     id: 'total',
 *     accessorKey: 'total',
 *     header: 'Total',
 *     align: 'right',
 *     cell: ({row}) => formatCurrency(row.original.total),
 *   },
 * ];
 * ```
 */
export interface DataTableColumnDef<TData extends RowData, TValue = unknown> extends Omit<
  ColumnDef<DataTableFeatures, TData, TValue>,
  'id' | 'header'
> {
  /**
   * Unique column id, and the key everything else uses: persisted widths and visibility,
   * filter state, and the sort field reported through `onServerStateChange`. Match the API's
   * field name and no mapping is needed. Changing it later orphans persisted state.
   */
  readonly id: string;

  /** Field on the row to read. Use this or `accessorFn`, not both. */
  readonly accessorKey?: keyof TData;

  /**
   * Compute the value instead of reading a field, for a column that is derived
   * (`(row) => row.firstName + ' ' + row.lastName`). It feeds client-side sorting and
   * filtering, and export when `cell` gives it no text, so a display-only transform belongs
   * in `cell` instead.
   */
  readonly accessorFn?: (row: TData, index: number) => TValue;

  /**
   * 1.x's name for `sortFn`, read as `sortFn` until 3.0 with one warning per column in
   * development. When both are set, `sortFn` wins.
   *
   * @deprecated Use `sortFn`. Removed in 3.0.
   */
  readonly sortingFn?: SortFnOption<DataTableFeatures, TData>;

  /**
   * Header text, or a render function for a header that needs its own markup.
   *
   * A string is title-cased by the table's `headerCase`; pass `headerCase="none"` on the
   * table when a header is an acronym or a product name that must survive verbatim.
   *
   * CSV and Excel export head the column with `meta.label` when it is a string, then with
   * this header when it is a string, then with the id made readable (`payout_status`
   * becomes "Payout status"). Give a render-function header a `meta: {label}` to control
   * what the file says.
   */
  readonly header: string | ((props: HeaderContext<DataTableFeatures, TData, TValue>) => ReactNode);

  // Display options
  /**
   * Hidden until the user shows it from the Columns menu. This is the column's default, not
   * a saved choice: with `tableId` set, storage keeps only what the user changed, so a column
   * that turns `hidden` in a later release is hidden for everyone who never toggled it.
   * `initialColumnVisibility` on the table wins over it. Ignored when `enableHiding` is
   * false, since the user would have no way to show the column.
   */
  readonly hidden?: boolean;
  /** Enable hiding for this column (default: true) */
  readonly enableHiding?: boolean;
  /** Column pinning position */
  readonly sticky?: 'left' | 'right';
  /** Text alignment */
  readonly align?: 'left' | 'center' | 'right';
  /** Enable text truncation with ellipsis */
  readonly truncate?: boolean;
  /** Max width for truncation */
  readonly maxWidth?: number;
  /**
   * `false` keeps a visible column out of every CSV and Excel export, for a column that
   * makes no sense in a file: a thumbnail, a cell of buttons. Defaults to `true`. A hidden
   * column is never exported either way, and JSON export writes the records whole.
   */
  readonly enableExport?: boolean;
  /** Cell overflow behavior (ellipsis, wrap, or truncate) */
  readonly overflow?: CellOverflowMode;

  // Sorting
  /** Enable sorting for this column */
  readonly enableSorting?: boolean;
  /** Sort descending first when clicked */
  readonly sortDescFirst?: boolean;

  // Filtering
  /** `false` leaves this column out of the filter panel. The table also needs `enableFiltering`. */
  readonly enableFiltering?: boolean;
  /**
   * Which control, and what it offers. `{type: 'select', options}` for a known set,
   * `{type: 'text', placeholder}` for free text, `{type: 'custom', renderFilter}` for
   * anything else (a date range, a lookup).
   *
   * In server-side mode the value is passed through to `onServerStateChange` and the server
   * decides what it means; nothing is filtered locally.
   */
  readonly filterConfig?: ColumnFilterConfig<TData>;

  // Sizing
  /** Enable column resizing */
  readonly enableResizing?: boolean;
  /** Minimum column width */
  readonly minSize?: number;
  /** Maximum column width */
  readonly maxSize?: number;
  /** Default column width */
  readonly size?: number;

  // Grouping
  /** Enable grouping by this column */
  readonly enableGrouping?: boolean;

  // Mobile display
  /**
   * Include this column in the card view. A card that shows every column is a table again,
   * so pick the three or four that identify the record.
   */
  readonly showInMobileCard?: boolean;
  /** Shorter label for the card, where the header text is often too long. */
  readonly mobileLabel?: string;
  /** Position in the card, lowest first. The lowest becomes the card's title. */
  readonly mobileOrder?: number;
  /** Layout for this column's content in mobile card: 'inline' places label and value side-by-side, 'stacked' places value on a new line (default: 'inline') */
  readonly mobileContentLayout?: MobileContentLayout;
  /** Overflow behavior for this column's content in mobile card (default: 'wrap') */
  readonly mobileOverflow?: MobileOverflow;

  // Inline editing
  /** Enable inline editing for this column */
  readonly enableEditing?: boolean;
  /** Edit configuration */
  readonly editConfig?: ColumnEditConfig<TData>;

  // Custom cell renderer
  /**
   * Render the cell yourself. `props.row.original` is the record, `props.getValue()` the
   * accessed value.
   *
   * Presentation only for sorting and filtering, which read the accessor, not this. So a
   * `cell` that formats a number keeps sorting numeric, while a `cell` that invents a value
   * out of nothing will sort as something else.
   *
   * CSV and Excel export write the text this cell shows, so the file matches the screen: a
   * chip exports its label, a formatted amount exports formatted. A cell that shows no text
   * (an icon, a switch) exports the accessor value instead. To read that text the export
   * mounts the cell once for every row, hidden, so a cell that fetches on mount will fetch
   * for every row.
   */
  readonly cell?: (props: CellContext<DataTableFeatures, TData, TValue>) => ReactNode;

  // Footer
  /** Footer content */
  readonly footer?: string | ((props: HeaderContext<DataTableFeatures, TData, TValue>) => ReactNode);
}

// ============================================================================
// ACTION TYPES
// ============================================================================

/**
 * One entry in a row's overflow menu.
 *
 * `hidden` and `disabled` take the row, which is the point: an action that cannot apply to
 * a row should not be offered, rather than offered and then refused.
 *
 * @example
 * ```tsx
 * const rowActions: RowAction<Order>[] = [
 *   {id: 'view', label: 'View', icon: <VisibilityIcon />, onClick: (o) => navigate(`/orders/${o.id}`)},
 *   {
 *     id: 'cancel',
 *     label: 'Cancel order',
 *     color: 'error',
 *     divider: true,                             // separates the destructive one
 *     hidden: (o) => o.status === 'cancelled',   // already cancelled, so do not offer it
 *     onClick: (o) => void cancelOrder(o.id),
 *   },
 * ];
 * ```
 */
export interface RowAction<TData> {
  /** Stable identity for the menu item. Not shown. */
  readonly id: string;
  /** Menu text. Also the accessible name, so make it a verb phrase. */
  readonly label: string;
  /** Optional leading icon. Import it deep-path (`@mui/icons-material/Edit`), never from the barrel. */
  readonly icon?: ReactNode;
  /**
   * What the action does. Return type is `void | Promise<void>`, and the table does not
   * await it: an async handler owns its own errors and its own toast.
   */
  readonly onClick: (row: TData, context: RowActionContext) => void | Promise<void>;
  /**
   * Greyed out but still visible, which tells the user the action exists. Give
   * `disabledReason` to say why it is unavailable.
   */
  readonly disabled?: boolean | ((row: TData) => boolean);
  /**
   * Why the action is unavailable on this row, shown under the label while `disabled` holds
   * and linked to the item as its accessible description. A disabled menu item takes no
   * pointer events, so a tooltip cannot carry this. A function gets the row, so the reason can
   * name what blocks it ("Used by 3 people"); return `undefined` for no reason. Ignored on a
   * row where the action is enabled. A menu holding a reason lets the arrow keys stop on its
   * disabled items, so a keyboard user reaches the reason too.
   */
  readonly disabledReason?: string | ((row: TData) => string | undefined);
  /** Removed from the menu entirely. Use for actions that make no sense for this row. */
  readonly hidden?: boolean | ((row: TData) => boolean);
  /** Theme colour for the item. `'error'` for destructive ones. */
  readonly color?: 'inherit' | 'primary' | 'secondary' | 'error' | 'warning' | 'success' | 'info';
  /** Draw a divider above this item, to separate a destructive action from the routine ones. */
  readonly divider?: boolean;
}

/** What a row action is handed besides the row. A handler that takes only the row can ignore it. */
export interface RowActionContext {
  /** Opens the detail panel on this row. A no-op when `renderRowDetail` is not set. */
  readonly openRowDetail: () => void;
}

/**
 * What a bulk action reports when some rows went through and some did not. Both lists hold
 * row ids as `getRowId` returns them.
 *
 * @example
 * ```ts
 * onClick: async (rows) => {
 *   const {ok, errors} = await markPaid(rows.map((r) => r.id));
 *   return {succeeded: ok, failed: errors.map((e) => e.id)};
 * }
 * ```
 */
export interface BulkActionResult {
  readonly succeeded: readonly string[];
  readonly failed: readonly string[];
}

/**
 * What a bulk action is told besides the rows.
 *
 * @example
 * ```ts
 * onClick: (rows, {allMatching, state}) =>
 *   allMatching ? archiveWhere(state.columnFilters, state.globalFilter) : archive(rows.map((r) => r.id)),
 * ```
 */
export interface BulkActionContext {
  /**
   * The user took the sticky bar's "Select all N matching". The rows passed are still only
   * the page, so act on `state`'s filters, not on the ids.
   */
  readonly allMatching: boolean;
  /** The table's state when the action ran: the same object `onServerStateChange` reports. */
  readonly state: ServerTableState;
}

/**
 * One button in the bar that replaces the toolbar while rows are selected.
 *
 * Receives the selected rows. In server-side mode "select all" means the current page, so
 * an action meant to apply to every matching row should send the filter state to the server
 * instead of a list of ids.
 *
 * @example
 * ```tsx
 * const bulkActions: BulkAction<Order>[] = [
 *   {id: 'assign', label: 'Assign driver', onClick: (rows) => void assign(rows.map((r) => r.id))},
 *   {
 *     id: 'cancel',
 *     label: 'Cancel',
 *     color: 'error',
 *     confirmMessage: (count) => `Cancel ${count} orders? This cannot be undone.`,
 *     onClick: (rows) => void cancelMany(rows.map((r) => r.id)),
 *   },
 * ];
 * ```
 */
export interface BulkAction<TData> {
  /** Stable identity for the button. Not shown. */
  readonly id: string;
  /** Button text, and its accessible name. */
  readonly label: string;
  /** Optional leading icon. Deep-path import only. */
  readonly icon?: ReactNode;
  /**
   * Runs over every selected row at once. Return the promise and the bulk buttons stay
   * disabled until it settles. One that rejects is logged and the selection is kept, so
   * the same rows can be tried again; telling the user is the action's own job.
   *
   * Return nothing and the selection clears, as for a run that worked. Return a
   * {@link BulkActionResult} when some rows can fail on their own: the ones that failed
   * stay selected for a retry, the bar says how many of each, and `onBulkActionResult`
   * hears it.
   *
   * The second argument says whether the user chose every matching row rather than the
   * page; see {@link BulkActionContext}.
   */
  readonly onClick: (
    selectedRows: TData[],
    context: BulkActionContext,
  ) => void | BulkActionResult | Promise<void | BulkActionResult>;
  /** Disable based on the selection, e.g. a limit on how many rows the endpoint takes. */
  readonly disabled?: boolean | ((selectedRows: TData[]) => boolean);
  /**
   * Show a confirmation dialog first. Pass a function to put the count in the message, which
   * is the difference between "Are you sure?" and "Cancel 34 orders?".
   */
  readonly confirmMessage?: string | ((count: number) => string);
  /** Theme colour for the button. `'error'` for destructive ones. */
  readonly color?: 'inherit' | 'primary' | 'secondary' | 'error' | 'warning' | 'success' | 'info';
}

// ============================================================================
// SERVER-SIDE TYPES
// ============================================================================

/**
 * What {@link useServerSidePagination} sends to a `queryFn`, before any transform.
 *
 * This is the package's own vocabulary, not any particular API's. Almost no backend takes
 * exactly these names, which is what `transformParams` in {@link ServerSideTransformers} is
 * for: map once, in one place, instead of at every call site.
 *
 * Only relevant when using the `@vt-labs/datatable/server` entry point. Driving the table from
 * `onServerStateChange` gives you {@link ServerTableState} instead, and you build the params
 * yourself.
 */
export interface ServerSideParams {
  /** Page number, 1-INDEXED, unlike TanStack's `pageIndex`. */
  page: number;
  /** Rows per page. */
  pageSize: number;
  /** Column id of the active sort, when single-sorting. */
  sortBy?: string;
  /** Direction of the active sort. */
  sortOrder?: 'asc' | 'desc';
  /** Every active sort, in priority order, when multi-sort is on. */
  multiSort?: {field: string; order: 'asc' | 'desc'}[];
  /** The search box's debounced value. Which fields it matches is the server's decision. */
  globalFilter?: string;
  /**
   * Per-column filters, each with the comparison its control means. A range arrives as the
   * control stored it: `[min, max]` for a number (a missing bound is `null`), `{from, to}`
   * for a date.
   */
  filters?: {
    field: string;
    operator: FilterOperator;
    value: unknown;
  }[];
}

/**
 * The response shape {@link useServerSidePagination} expects. An API that returns something
 * else is adapted with `transformResponse` rather than by reshaping the API.
 *
 * `meta.total` is what the pager needs; the rest is convenience. Treat every field as
 * possibly missing when you write the transform: a partial envelope is a normal failure.
 */
export interface ServerSideResponse<TData> {
  readonly data: TData[];
  readonly meta: {
    readonly total: number;
    readonly page: number;
    readonly limit: number;
    readonly totalPages: number;
    readonly hasNextPage: boolean;
    readonly hasPreviousPage: boolean;
  };
}

/**
 * The adapter between this package's vocabulary and a real API's.
 *
 * @example
 * ```ts
 * const transformers: ServerSideTransformers<Order> = {
 *   transformParams: (p) => ({page: p.page, limit: p.pageSize, search: p.globalFilter}),
 *   transformResponse: (raw) => {
 *     const body = raw as {items?: Order[]; count?: number};
 *     return {
 *       data: body.items ?? [],
 *       meta: {total: body.count ?? 0, page: 1, limit: 25, totalPages: 1,
 *              hasNextPage: false, hasPreviousPage: false},
 *     };
 *   },
 * };
 * ```
 */
export interface ServerSideTransformers<TData> {
  readonly transformParams?: (params: ServerSideParams) => Record<string, unknown>;
  readonly transformResponse?: (response: unknown) => ServerSideResponse<TData>;
}

// ============================================================================
// EVENT HANDLER TYPES
// ============================================================================

/** Row event handlers */
export interface RowEventHandlers<TData> {
  readonly onRowClick?: (row: TData) => void;
  readonly onRowDoubleClick?: (row: TData) => void;
}

/** Table event handlers */
export interface TableEventHandlers<TData extends RowData> extends RowEventHandlers<TData> {
  readonly onSelectionChange?: (selectedRows: TData[]) => void;
  readonly onExportStart?: (format: ExportFormat) => void;
  readonly onExportComplete?: (format: ExportFormat, success: boolean) => void;
}

// ============================================================================
// MAIN TABLE CONFIG
// ============================================================================

/**
 * Consolidated server-facing table state, emitted via `onServerStateChange`.
 *
 * This is the single source of truth a parent uses to build server query params.
 * The DataTable owns this state internally (including any persisted values);
 * the parent only observes it. It is emitted once on mount with the resolved
 * initial state (persisted ?? defaults) so the parent can fire exactly one
 * request at the correct page size, then again whenever any slice changes.
 */
export interface ServerTableState {
  readonly pagination: PaginationState;
  readonly sorting: SortingState;
  readonly columnFilters: ColumnFiltersState;
  readonly globalFilter: string;
}

/** The table's only contact with a router. The table never imports one. */
export interface DataTableUrlState {
  /**
   * The current search params. Called on mount, when `subscribe` reports a change, and when
   * this object's identity changes.
   */
  read(): URLSearchParams;
  /**
   * Write new params. `params` is the full search string: whatever `read()` returned, with
   * the table's own keys replaced or removed. `replace: true` means "do not add a history entry".
   */
  write(params: URLSearchParams, options: {readonly replace: boolean}): void;
  /**
   * Optional. Call `listener` whenever the URL changes from outside the table (back, forward,
   * a link). Return an unsubscribe function. Without it, the table only notices a change
   * when it receives a new adapter object.
   */
  subscribe?(listener: () => void): () => void;
}

/**
 * What a saved view holds. Plain JSON, safe to store as-is in a database column. It never holds
 * the page number or the selection; density, wrap and grouping stay device-wide.
 */
export interface SavedViewState {
  readonly version: 1;
  readonly sorting: SortingState;
  readonly columnFilters: ColumnFiltersState;
  readonly globalFilter: string;
  readonly pageSize: number;
  /** Layout as preferences: only what differs from the column defaults. */
  readonly columnOrder?: ColumnOrderState;
  readonly columnVisibility?: ColumnVisibilityState;
  readonly columnSizing?: Record<string, number>;
  readonly columnPinning?: ColumnPinningState;
}

/** A named view, as a {@link DataTableViewStore} keeps it. */
export interface SavedView {
  readonly id: string;
  readonly name: string;
  /** At most one view per table is the default; the table enforces it. */
  readonly isDefault: boolean;
  readonly state: SavedViewState;
}

/** Where saved views are kept. The table's default keeps them in localStorage under `tableId`. */
export interface DataTableViewStore {
  list(tableId: string): Promise<SavedView[]>;
  /** Create or update by `id`. Resolve with the stored view; its `id` may differ, and the table adopts it. */
  save(tableId: string, view: SavedView): Promise<SavedView>;
  remove(tableId: string, viewId: string): Promise<void>;
}

/**
 * The 1.x shape of `initialColumnPinning`: `left` is read as `start` and `right` as `end`.
 *
 * @deprecated Since 2.0. Pass `{start, end}`; this shape is removed in 3.0.
 */
export interface LegacyColumnPinningState {
  /** @deprecated Since 2.0. Use `start`. */
  readonly left?: string[];
  /** @deprecated Since 2.0. Use `end`. */
  readonly right?: string[];
}

/**
 * Persisted table state (saved to localStorage). The column layout fields hold only what the
 * user changed; the column defs and the `initial*` props fill in the rest at mount.
 */
export interface PersistedTableState {
  /** The entry's shape. Missing on an entry written before preferences-only persistence. */
  readonly version?: number;
  readonly sorting?: SortingState;
  readonly columnFilters?: ColumnFiltersState;
  readonly globalFilter?: string;
  readonly columnOrder?: ColumnOrderState;
  readonly columnPinning?: ColumnPinningState;
  readonly columnSizing?: Record<string, number>;
  readonly columnVisibility?: ColumnVisibilityState;
  readonly density?: TableDensity;
  readonly pageSize?: number;
  readonly pageIndex?: number;
  readonly grouping?: string[];
  /** The Display menu's "Wrap cells" */
  readonly wrapCells?: boolean;
}

/** How `fillHeight` sizes the table's scroll box. Every field is optional. */
export interface FillHeightOptions {
  /**
   * The least the body is given, in pixels. On a window too short for the toolbar, the
   * header, the pager and this many pixels of rows, the page scrolls instead of the table
   * shrinking to a sliver.
   *
   * @defaultValue `240`
   */
  readonly minBodyHeight?: number;
  /**
   * Trim the box so its bottom edge falls on a row border, so the last row in view is not
   * cut mid-line. Not trimmed where that would leave less than `minBodyHeight`, such as with
   * a tall expanded row at the top. Off, the box takes all the space there is.
   *
   * @defaultValue `true`
   */
  readonly wholeRows?: boolean;
  /**
   * Pixels to keep free under the table for something the table cannot see below it, such
   * as a page footer. The padding and margins of the elements around the table are already
   * counted, except a margin inside a flex or grid parent, which belongs here. Ignored in
   * fullscreen.
   *
   * @defaultValue `0`
   */
  readonly bottomOffset?: number;
}

/** Main table configuration props */
export interface DataTableProps<TData extends RowData> extends TableEventHandlers<TData> {
  // Data
  /**
   * Column definitions. Stable identity matters: build this array as a module constant or
   * memoize it, because a new array on every parent render rebuilds the table instance.
   *
   * @see {@link DataTableColumnDef} for the per-column options.
   */
  readonly columns: readonly DataTableColumnDef<TData>[];
  /**
   * The rows to render.
   *
   * In server-side mode this is ONE PAGE, not the dataset. Anything the table derives from
   * `data` (a footer total, a "select all" set, an export of "everything") is therefore
   * derived from that page only. Pass `totalRows` so the pager knows the real size.
   */
  readonly data: readonly TData[];
  /**
   * Total number of rows on the server, across all pages. Required whenever
   * `manualPagination` is on, since `data.length` is one page and the pager would otherwise
   * report "1 of 1".
   *
   * Read it defensively from the response (`response?.meta?.total ?? 0`); a partial envelope
   * is a normal failure mode, not an exceptional one.
   */
  readonly totalRows?: number;

  // Identification
  /**
   * Stable, unique id for this table. It is the persistence key: sorting, filters, column
   * order/sizing/visibility, density and page size are written to `localStorage` under it
   * and restored on the next mount.
   *
   * The column layout is stored as preferences: only the visibility, order, widths and
   * pinning the user changed, never the defaults the column defs and the `initial*` props
   * declare. A default changed in a later release therefore reaches every user who never
   * touched that setting, and a column that no longer exists is dropped from storage on load.
   *
   * Omit it and the table keeps working, statelessly, which is what a story or a modal
   * usually wants. Two tables that share an id share their state, so a detail-page sub-list
   * gets its own id even when it reuses the same columns.
   *
   * @see {@link getTableStateStorageKey} for the exact key, if an app has to migrate one.
   */
  readonly tableId?: string;
  /**
   * Keep filters, search, sort, page and page size in the URL. Column layout never goes
   * there. Pass `useBrowserUrlState()` when nothing else owns the URL, or wrap your router
   * (see recipes).
   *
   * A URL that holds any of the table's keys decides the state on mount, ahead of the
   * stored entry. After that a change is a new history entry, or a replace when only the
   * search moved, and back and forward are applied without being written back.
   */
  readonly urlState?: DataTableUrlState;
  /**
   * Show saved views as tabs above the toolbar. Each tab holds its own filters, search, sort,
   * page size and column layout, and saves itself as it changes. Needs `tableId`; without one
   * it is ignored, with a warning in development.
   *
   * `views` and `tableId` are read once, on mount. Changing either later does not turn the tabs
   * on or off or move them to another id; give the table a React `key` to remount it instead.
   */
  readonly views?: boolean;
  /**
   * Where saved views are kept, with `views`. Defaults to this browser's localStorage under
   * `tableId`. Pass one to keep views on your backend. Unnamed tabs never reach it.
   *
   * Read when the table calls it, so an object written inline is fine. It is listed once, on
   * mount: a different store passed later takes the next save, but is not listed.
   */
  readonly viewStore?: DataTableViewStore;
  /**
   * How to identify a row. Defaults to `row.id`, which {@link RowData} requires.
   * Override only when the stable identity lives somewhere else (a composite key, a uuid
   * under another name). Row selection and expansion state are keyed by this.
   */
  readonly getRowId?: (row: TData) => string;

  // Loading/Error states
  /**
   * First load, when there is nothing to show yet. Renders the skeleton in place of the
   * body and keeps the toolbar mounted so the layout does not jump when rows arrive.
   *
   * @defaultValue `false`
   */
  readonly isLoading?: boolean;
  /**
   * A refetch is in flight while rows are already on screen (page change, filter change,
   * background revalidation). Shows a subtle indicator instead of replacing the table, so
   * the user does not lose their place. With React Query, this is `isFetching`.
   *
   * @defaultValue `false`
   */
  readonly isFetching?: boolean;
  /**
   * The request failed. Renders the error state in place of the body.
   *
   * @defaultValue `false`
   */
  readonly isError?: boolean;
  /** Message for the error state. Keep it about the data, not the exception. */
  readonly error?: string | null;
  /**
   * Retry handler. Without it the error state is a dead end with no button; with it the
   * user can retry in place. With React Query, pass `refetch`.
   */
  readonly onRetry?: () => void;

  // Server-side mode
  /**
   * The server paginates. The table stops slicing `data` and renders it as-is, and the
   * pager sizes itself from `totalRows`.
   *
   * Turn this on together with `totalRows` and `onServerStateChange`. Leaving it off while
   * feeding one page at a time is the classic bug: the table paginates the page it was
   * given and shows "1 to 10 of 10" over a set of thousands.
   *
   * @defaultValue `false`
   */
  readonly manualPagination?: boolean;
  /**
   * The server sorts. Header clicks still update the sort state and the arrows, but the
   * table does not reorder the rows it was handed; the new state arrives through
   * `onServerStateChange` and the next response is expected to be sorted.
   *
   * @defaultValue `false`
   */
  readonly manualSorting?: boolean;
  /**
   * The server filters. The filter UI and the global search still drive state and emit it,
   * but rows are not removed locally; the next response is expected to be filtered.
   *
   * @defaultValue `false`
   */
  readonly manualFiltering?: boolean;
  /**
   * Footer totals the API computed, by column id: `{amount: 18250.5}`. Read in server mode
   * (`manualPagination` or `manualFiltering`), where the table holds one page and a total
   * worked out over it would be wrong, so the table never computes one there. A column
   * that is missing or `null` here gets an empty footer cell, not a zero. The column's
   * `meta.formatAggregate` still formats the value. See {@link Aggregate}.
   */
  readonly aggregates?: Readonly<Record<string, number | null>>;

  // Pagination
  /** Render the pager and page the rows. Default `true`. */
  readonly enablePagination?: boolean;
  /**
   * Page size for the first render. Ignored when a persisted size exists for this
   * `tableId`, which is why a page hook seeds its query from
   * {@link useTableServerState} rather than from this value.
   *
   * @defaultValue {@link DEFAULT_PAGE_SIZE}
   */
  readonly pageSize?: number;
  /**
   * Choices in the rows-per-page menu.
   *
   * @defaultValue {@link DEFAULT_PAGE_SIZE_OPTIONS}
   */
  readonly pageSizeOptions?: readonly number[];
  /**
   * The current page, zero-based like `ServerTableState.pagination.pageIndex`. Leave it out
   * and the table keeps its own page. Set, the table starts on it and moves to it whenever it
   * changes, so a page can hold the page number beside filters of its own and send the table
   * back to the first page when one of them changes (`pageIndex={0}`). The table's own moves
   * (the pager, a page size change, its filters and search going back to the first page) are
   * reported through `onPageIndexChange`, for the host to write back. Ahead of the URL, a
   * saved view and the stored entry on mount. A value that is not a whole number of zero or
   * more is ignored.
   *
   * @example
   * ```tsx
   * const [page, setPage] = useState(0);
   * const [type, setType] = useState<string | null>(null);
   *
   * <TypeFilter value={type} onChange={(next) => { setType(next); setPage(0); }} />
   * <DataTable
   *   manualPagination
   *   totalRows={total}
   *   data={rows}
   *   columns={columns}
   *   pageIndex={page}
   *   onPageIndexChange={setPage}
   * />
   * ```
   */
  readonly pageIndex?: number;
  /**
   * Called with the new zero-based page whenever the table moves to another page itself. Not
   * called for a move `pageIndex` made. Pairs with `pageIndex`; it also works alone, to watch
   * the page without holding it.
   */
  readonly onPageIndexChange?: (pageIndex: number) => void;
  /**
   * The one way to observe server-facing state. Fires once on mount with the resolved
   * initial state (persisted values if any, otherwise the defaults), then on every
   * pagination, sorting, column-filter or global-filter change.
   *
   * The table OWNS this state. Do not mirror it back in as props: build query params from
   * what the callback reports, and gate the query until the first emit so a persisted page
   * size cannot cause a throwaway fetch at the default size.
   *
   * Pass a stable function ({@link useTableServerState} returns one).
   *
   * @example
   * ```tsx
   * const {serverState, onServerStateChange} = useTableServerState('orders', {pageSize: 25});
   *
   * const params = useMemo(() => ({
   *   page: serverState.pagination.pageIndex + 1, // most APIs are 1-indexed
   *   limit: serverState.pagination.pageSize,
   *   search: serverState.globalFilter || undefined,
   *   sortBy: serverState.sorting[0]?.id,
   *   sortOrder: serverState.sorting[0]?.desc ? 'desc' : 'asc',
   * }), [serverState]);
   *
   * const {data, isLoading, isFetching, isError, refetch} = useQuery({
   *   queryKey: ['orders', params],
   *   queryFn: () => fetchOrders(params),
   *   placeholderData: keepPreviousData, // keeps rows on screen while the next page loads
   * });
   *
   * return (
   *   <DataTable
   *     tableId="orders"
   *     columns={columns}
   *     pageSize={25} // the same default as the hook: the table's own is what it emits
   *     data={data?.data ?? []}
   *     totalRows={data?.meta?.total ?? 0}
   *     manualPagination
   *     manualSorting
   *     manualFiltering
   *     isLoading={isLoading}
   *     isFetching={isFetching}
   *     isError={isError}
   *     onRetry={refetch}
   *     onServerStateChange={onServerStateChange}
   *   />
   * );
   * ```
   */
  readonly onServerStateChange?: (state: ServerTableState) => void;

  // Sorting
  /** Sortable headers. Default `true`. Individual columns can opt out with `enableSorting: false`. */
  readonly enableSorting?: boolean;
  /**
   * Shift-click adds a second and third sort instead of replacing the first. Most APIs take
   * one sort field, so leave this off unless the endpoint accepts a list.
   *
   * @defaultValue `false`
   */
  readonly enableMultiSort?: boolean;
  /**
   * Sort for the first render, overridden by a persisted sort for this `tableId`.
   * A list almost always wants one (newest first), or the first page is in insertion order.
   *
   * @defaultValue `[]`
   */
  readonly initialSorting?: SortingState;

  // Filtering
  /**
   * Per-column filters. Every column gets a control, a text box unless its `filterConfig`
   * says otherwise, except one with `enableFiltering: false`. Where the table filters its
   * own rows, a column with no accessor and no `filterFn` gets none either.
   *
   * @defaultValue `true`
   */
  readonly enableFiltering?: boolean;
  /**
   * The single search box in the toolbar. Debounced before it reaches `onServerStateChange`.
   * With it off, a table that filters its own rows ignores a stored or initial search.
   *
   * @defaultValue `true`
   */
  readonly enableGlobalFilter?: boolean;
  /**
   * A row of chips under the toolbar, one per active column filter plus one for the search,
   * each saying what the request sends: "Status is not Cancelled", "Total between 10 and
   * 50". A filter's chip removes it, "Clear all" removes everything, and both go back to
   * page 1. The words come from `labels` (`filterChip`, `filterOperator` and the rest).
   * @defaultValue false
   */
  readonly enableFilterChips?: boolean;
  /**
   * Which end of the filter panel's header holds its close button. `'start'` puts it before
   * the title, at the left in a left-to-right layout. `'end'` reads title, then "Clear all"
   * while filters are active, then close at the right edge, the title taking the free space:
   * the side most app drawers and dialogs close from.
   *
   * @defaultValue `'start'`
   */
  readonly filterPanelCloseSide?: 'start' | 'end';
  /** Placeholder for the search box. Also its accessible name, so make it say what it searches. */
  readonly globalFilterPlaceholder?: string;
  /**
   * Helper text under the search box. Worth setting in server-side mode, where only the
   * backend knows which fields it actually matches ("Searches reference, customer, status").
   */
  readonly globalFilterHelperText?: string;
  /**
   * Column filters for the first render, overridden by persisted filters. Use it to seed a
   * deep link ("show me the failed ones") without making the filter permanent.
   *
   * @defaultValue `[]`
   */
  readonly initialFilters?: ColumnFiltersState;
  /**
   * Search term for the first render, overridden by a persisted one.
   *
   * @defaultValue `''`
   */
  readonly initialGlobalFilter?: string;

  // Column management
  /**
   * Drag a header to reorder. Persisted per `tableId`.
   *
   * @defaultValue `true`
   */
  readonly enableColumnOrdering?: boolean;
  /**
   * Drag a header edge to resize. Persisted per `tableId`.
   *
   * @defaultValue `false`
   */
  readonly enableColumnResizing?: boolean;
  /**
   * Pin columns left or right; pinned cells stay put while the rest scrolls horizontally.
   *
   * @defaultValue `true`
   */
  readonly enableColumnPinning?: boolean;
  /**
   * The Columns menu in the toolbar: show and hide, plus reordering and freezing when those
   * are on. Persisted per `tableId`. A search box matches a column's header text and its id,
   * and "Reset columns" puts order, visibility, widths and freezing back to the defaults.
   *
   * Give a column `meta: {group: 'Billing'}` to list it under a "Billing" heading. Groups
   * appear in the order their first column does, after the ungrouped columns, and a drag or
   * an arrow key moves a column only inside its own group.
   *
   * @defaultValue `true`
   */
  readonly enableColumnVisibility?: boolean;
  /**
   * Column order for the first render, overridden by a persisted order.
   *
   * @defaultValue `[]`
   */
  readonly initialColumnOrder?: ColumnOrderState;
  /**
   * Pinned columns for the first render, e.g. `{start: ['reference']}`. A side left out pins
   * nothing there.
   */
  readonly initialColumnPinning?: Partial<ColumnPinningState> | LegacyColumnPinningState;
  /**
   * Hidden columns for the first render: `{internalId: false}`.
   *
   * @defaultValue `{}`
   */
  readonly initialColumnVisibility?: ColumnVisibilityState;
  /** Notification only. The table already persists the order; nothing needs feeding back. */
  readonly onColumnOrderChange?: (order: ColumnOrderState) => void;
  /** Notification only. The table already persists visibility; nothing needs feeding back. */
  readonly onColumnVisibilityChange?: (visibility: ColumnVisibilityState) => void;

  // Row selection
  /**
   * Checkbox column. Pass a predicate to make it conditional, so a row that cannot take the
   * bulk action is not selectable rather than selectable and then rejected.
   *
   * @example `enableRowSelection={(row) => row.original.status !== 'cancelled'}`
   *
   * @defaultValue `false`
   */
  readonly enableRowSelection?: boolean | ((row: Row<DataTableFeatures, TData>) => boolean);
  /** Allow more than one row selected. Default `true`; `false` gives radio-like behaviour. */
  readonly enableMultiRowSelection?: boolean;
  /**
   * Rows selected on the first render, keyed by row id: `{'ord_1': true}`.
   *
   * @defaultValue `{}`
   */
  readonly initialRowSelection?: RowSelectionState;
  /**
   * Selection changed. Gives the raw `{[rowId]: true}` map; for the row objects themselves
   * use `onSelectionChange`, which is passed the selected `TData[]`.
   */
  readonly onRowSelectionChange?: (selection: RowSelectionState) => void;

  // Row actions
  /**
   * Per-row actions, rendered in an overflow menu in the last column.
   *
   * @see {@link RowAction}, whose `hidden`/`disabled` take the row.
   */
  readonly rowActions?: readonly RowAction<TData>[];
  /**
   * Actions over the current selection. The bar replaces the toolbar while anything is
   * selected. Requires `enableRowSelection`.
   *
   * @see {@link BulkAction}, whose `confirmMessage` gates destructive ones.
   */
  readonly bulkActions?: readonly BulkAction<TData>[];
  /**
   * Where the bulk bar sits. `'inline'` (the default) replaces the toolbar's row above the
   * table. `'sticky'` floats at the bottom of the viewport so it stays in view while the
   * user scrolls, and, when `manualPagination` is on, the whole page is selected and
   * `totalRows` is larger, offers "Select all N matching"; actions then get
   * `allMatching: true`. Desktop only: on mobile the actions stay in the toolbar menu.
   *
   * @defaultValue `'inline'`
   */
  readonly bulkActionsPosition?: 'inline' | 'sticky';
  /**
   * A bulk action returned a {@link BulkActionResult}. Called after the selection has
   * narrowed to the failed rows and the bar has shown its message, for logging or a toast.
   * Not called for an action that returns nothing.
   */
  readonly onBulkActionResult?: (action: BulkAction<TData>, result: BulkActionResult) => void;

  // Inline editing
  /**
   * Persist an edit. Receives the row id and only the CHANGED fields, so it maps onto a
   * PATCH. Reject the promise to keep the row in edit mode and surface the error; resolve it
   * and the table exits edit mode. The table does not mutate `data`, so refetch or update
   * the cache in here.
   */
  readonly onRowEdit?: (rowId: string, data: Partial<TData>) => Promise<void>;

  // Expanding rows
  /**
   * Expandable rows. Needs `renderExpandedRow` to have anything to show.
   *
   * @defaultValue `false`
   */
  readonly enableExpanding?: boolean;
  /**
   * Content for an expanded row, rendered in a full-width cell under it. Receives the
   * TanStack row, so `row.original` is the record.
   *
   * It renders only while expanded, which makes it a reasonable place to mount a small
   * detail query rather than over-fetching every row up front.
   */
  readonly renderExpandedRow?: (row: Row<DataTableFeatures, TData>) => ReactNode;
  /**
   * What opens a row: the chevron, a click anywhere on the row, or both.
   * `'row'` and `'both'` conflict with `onRowClick` navigation, so pick one job for a click.
   *
   * @defaultValue `'icon'`
   */
  readonly expandTrigger?: ExpandTrigger;
  /** Collapse/expand transition. Default `true`; turn off for very long expanded panels. */
  readonly animateExpansion?: boolean;

  // Grouping
  /**
   * Group rows under collapsible headers.
   *
   * Client-side only. It groups the rows the table holds, so with `manualPagination` it
   * groups one page, which is rarely what a user reads it as.
   *
   * @defaultValue `false`
   */
  readonly enableGrouping?: boolean;
  /**
   * Column ids to group by on the first render, outermost first.
   *
   * @defaultValue `[]`
   */
  readonly initialGrouping?: readonly string[];

  // Export
  /**
   * Export menu in the toolbar.
   *
   * The built-in export writes the rows the table HOLDS. In server-side mode that is the
   * current page, so under `manualPagination` the menu says "Current page only". Pass
   * `exportRows` to offer every row the filters match as well, or `onExport` to have the
   * server produce the file.
   *
   * @defaultValue `false`
   */
  readonly enableExport?: boolean;
  /**
   * Formats offered. CSV alone by default, because it is the only one of the three that
   * needs nothing installed: `xlsx` needs the optional `write-excel-file` peer, and without
   * it the menu still lists the item and the export fails at click time. Opt into the rest.
   *
   * @defaultValue `['csv']`
   */
  readonly exportFormats?: readonly ExportFormat[];
  /**
   * File name without extension.
   *
   * @defaultValue `'export'`
   */
  readonly exportFileName?: string;
  /**
   * Stop a spreadsheet from running an exported CSV cell as a formula. A cell that opens
   * with `=`, `+`, `-`, `@`, a tab or a carriage return gets a leading `'`, which Excel and
   * Sheets read as "this is text". Plain numbers such as `-5` are left alone.
   *
   * Switch it off when the file is read by a program rather than opened by a person, and
   * the extra quote would be data. Excel and JSON exports are not affected: neither runs a
   * text cell.
   *
   * @defaultValue `true`
   */
  readonly enableCsvFormulaGuard?: boolean;
  /**
   * Take over the export. Called instead of the built-in writer, with the format and the
   * rows currently held, which is the hook for "ask the server for the full file instead".
   * Return the promise when the work is asynchronous: `onExportComplete` waits for it, and
   * reports `false` if it rejects.
   */
  readonly onExport?: (format: ExportFormat, data: TData[]) => void | Promise<void>;
  /**
   * Fetch every row matching the current filters, for export. With it, the export menu
   * offers each format twice: for the current page, and for all matching rows, counted from
   * `totalRows`.
   *
   * Called with the table's state at the moment of the click, the same shape
   * `onServerStateChange` reports. Ignore `pagination` and ask your API for everything the
   * sorting, filters and search match. The table never guesses a page size your API might
   * refuse.
   *
   * While the promise is pending the menu shows progress and a Cancel item. Cancel drops the
   * rows when they arrive; it cannot stop the request itself. A rejection is logged, shown in
   * the menu as `labels.exportFailed`, and reported as `onExportComplete(format, false)`, as
   * is a cancel. The fetched rows go through the same columns as the page (CSV and Excel) or
   * whole (JSON and `onExport`).
   */
  readonly exportRows?: (state: ServerTableState) => Promise<readonly TData[]>;
  /**
   * The most rows "All matching" exports. When more rows match, the file holds the first
   * `exportRowLimit` of them, in the table's order, and the menu says so before the click.
   * `exportRows` may return every match; the table keeps only the first `exportRowLimit`.
   *
   * @defaultValue `10000`
   */
  readonly exportRowLimit?: number;

  // UI customization
  /**
   * Row height and padding preset. Persisted per `tableId` once the user picks one.
   *
   * @defaultValue `'comfortable'`
   * @see {@link DENSITY_CONFIG} for the exact heights.
   */
  readonly density?: TableDensity;
  /**
   * Let the user switch density from the toolbar.
   *
   * @defaultValue `false`
   */
  readonly enableDensityToggle?: boolean;
  /**
   * A Display menu in the toolbar: wrap cells, fullscreen, and fit columns to content.
   *
   * "Wrap cells" switches `cellOverflow` to `'wrap'` and back, and is persisted per `tableId`.
   * A column's own `overflow` still wins. "Fullscreen" is offered only where the browser
   * allows it, and `Escape` leaves it. "Fit columns to content" sizes each resizable column
   * to its widest rendered cell, header included, within its `minSize` and `maxSize`. It
   * needs `enableColumnResizing`, since without it the table does not apply column widths,
   * and it is not offered on the mobile card view.
   *
   * @defaultValue `false`
   */
  readonly enableDisplayMenu?: boolean;
  /**
   * Header stays visible while the body scrolls. Needs `maxHeight` to have a scroll container.
   *
   * @defaultValue `false`
   */
  readonly stickyHeader?: boolean;
  /** Cap on the scroll container: `480`, `'60vh'`. What `stickyHeader` and virtualization scroll inside. */
  readonly maxHeight?: number | string;
  /**
   * Size the scroll container so the table ends at the bottom of the window and its body is
   * the only thing that scrolls. A fixed share such as `maxHeight: '70vh'` ignores the page
   * header, the toolbar and the pager, and the page scrolls as well as the table. Measured
   * before the first paint and again when the window, the page or the table changes size,
   * and when rows are swapped; trimmed to whole rows unless `wholeRows` is `false`. In
   * fullscreen it fills the screen. Wins over `maxHeight`; has no effect on the mobile card
   * view, which has no scroll container. Pair it with `stickyHeader`.
   *
   * @defaultValue `false`
   */
  readonly fillHeight?: boolean | FillHeightOptions;
  /**
   * Shown when there are no rows. Say what is missing in this context ("No orders in this
   * date range") rather than "No data", which tells the user nothing about what to change.
   */
  readonly emptyMessage?: string;
  /**
   * Render the toolbar (search, filters, column menu, density, export). Default `true`.
   * Turning it off does not disable the features, it only hides their controls.
   */
  readonly showToolbar?: boolean;
  /**
   * Controls of the consumer's own, placed in the toolbar right after the search box: a
   * status menu that feeds a query param, a date range, a "New" button. The table renders
   * them as given and holds none of their state.
   *
   * - The table's active-filter chip and **Reset filters** cover only its own filters. A
   *   control here that filters is the consumer's to count and to reset.
   * - It is part of the toolbar, so `showToolbar={false}` hides it too.
   * - Below the `sm` breakpoint the toolbar stacks, and the search box shares its row with
   *   these controls instead of wrapping them onto the line under it. Several controls stay
   *   together and wrap among themselves if they do not fit.
   * - Tab order is the DOM order: search, these controls, then the table's own. The table
   *   adds no label or role around them, so give each control its own accessible name (an
   *   icon button needs `aria-label`).
   *
   * @example
   * ```tsx
   * <DataTable toolbarContent={<StatusFilterMenu value={status} onChange={setStatus} />} … />
   * ```
   */
  readonly toolbarContent?: ReactNode;
  /** Render the pager. Default `true`. `enablePagination={false}` is what stops the paging itself. */
  readonly showPagination?: boolean;
  /** `sx` for the outer container. For layout only (height, margins); style the look through the theme. */
  readonly containerSx?: Record<string, unknown>;
  /**
   * What a cell does with content wider than its column: ellipsis, wrap to more lines, or
   * hard truncate. Per-column `overflow` wins over this.
   *
   * @defaultValue `'ellipsis'`
   */
  readonly cellOverflow?: CellOverflowMode;
  /**
   * Letter casing applied to column headers (default: 'capitalize'). Use 'none' to render header strings verbatim.
   *
   * @defaultValue {@link DEFAULT_HEADER_CASE} (`'capitalize'`)
   */
  readonly headerCase?: HeaderCase;
  /**
   * Overrides for the table's own strings. Only the keys given are replaced; the rest
   * fall back to `DEFAULT_LABELS`. Pass a stable object (module constant, or memoized on
   * the active locale) so the table is not re-rendered on every parent render.
   */
  readonly labels?: Partial<DataTableLabels>;
  /**
   * Replaces a piece of chrome the table would otherwise render itself.
   *
   * The one slot today is `confirmDialog`, used before a destructive bulk action. Most
   * apps already have a confirmation dialog of their own, and two dialogs that look
   * different in the same product is the tell that a component was dropped in rather than
   * fitted. Pass yours and the table calls it instead.
   *
   * With `views`, deleting a saved view asks through it too. Closing an unnamed tab does not:
   * that dialog has three buttons (Cancel, Name it, Discard), one more than this slot's shape,
   * so it stays the table's own.
   *
   * Pass a stable component reference: a function declared inside render is a new
   * component type every render, which remounts the dialog and loses its state.
   *
   * @example
   * ```tsx
   * const slots = {confirmDialog: AppConfirmDialog}; // module constant
   *
   * <DataTable slots={slots} bulkActions={bulkActions} … />
   * ```
   */
  readonly slots?: DataTableSlots;
  /**
   * Date formats for the date column filter.
   *
   * `display` is what the picker shows and parses, so it follows the app's locale:
   * `'MM/DD/YYYY'` in the US, `'YYYY-MM-DD'` where that reads as normal. `value` is what
   * the filter puts into the filter state and therefore what reaches the server, so it
   * changes only when the API wants something other than ISO.
   *
   * Both are dayjs format strings.
   *
   * @defaultValue `{display: 'DD/MM/YYYY', value: 'YYYY-MM-DD'}`
   */
  readonly dateFormats?: DataTableDateFormats;
  /**
   * Per-row styling from the row's own data: a tint for an overdue order, a strikethrough
   * for a cancelled one. Read theme tokens rather than hex values so it follows the
   * consumer's palette, and do not carry meaning in colour alone.
   *
   * @example `getRowSx={(row) => (row.isOverdue ? {bgcolor: 'error.light'} : undefined)}`
   */
  readonly getRowSx?: (row: TData) => SxProps<Theme> | undefined;

  // Mobile
  /**
   * Breakpoint below which the card view replaces the table.
   *
   * @defaultValue `'sm'`
   */
  readonly mobileBreakpoint?: 'xs' | 'sm' | 'md';
  /**
   * Below `mobileBreakpoint`, render one card per row instead of a horizontally scrolling
   * table. Columns choose whether they appear with `showInMobileCard` and in what order with
   * `mobileOrder`; the first one is the card title.
   *
   * @defaultValue `true`
   */
  readonly enableMobileCardView?: boolean;
  /**
   * Replace the built-in card entirely. Receives the record and the row actions, and owns
   * the whole card, including rendering those actions.
   */
  readonly renderMobileCard?: (row: TData, actions?: readonly RowAction<TData>[]) => ReactNode;
  /**
   * What a tap on a built-in card does below `mobileBreakpoint`.
   *
   * `'select'` toggles the row's selection (and its expansion, with `enableExpanding`), then
   * calls `onRowClick`: how cards behaved before 2.0. `'open'` calls `onRowClick` and
   * nothing else, so a tap that opens a record never also selects it. Selection moves to the
   * checkbox, expansion to the chevron, and the card shows a chevron of its own.
   *
   * In both modes a card with `onRowClick` or a checkbox is a tab stop, named by its title:
   * `Enter` calls `onRowClick` and `Space` toggles the selection. A card from
   * `renderMobileCard` is the consumer's own and ignores this.
   *
   * @defaultValue `'open'` when `onRowClick` or `renderRowDetail` is set, `'select'`
   * otherwise. Before 2.0 it was always `'select'`.
   */
  readonly cardTapAction?: 'open' | 'select';

  // Row detail
  /**
   * Turns on the row detail panel and renders its body. Gets the row's record, as
   * `renderMobileCard` does.
   *
   * A row click opens it when `onRowClick` is not set; with both set, `onRowClick` keeps the
   * click and the panel opens from a row action through `context.openRowDetail()`. A card tap
   * opens it too, and `cardTapAction` defaults to `'open'`. In the panel, J or the down arrow
   * steps to the next row and K or the up arrow to the previous one, across pages, server
   * pages included. Escape closes it and puts focus back on the row.
   *
   * The panel follows the row by its id (`row.id`, or what `getRowId` returns), so a refetch
   * that reorders the page leaves it on the same record.
   */
  readonly renderRowDetail?: (row: TData) => ReactNode;
  /**
   * Where the detail panel opens on a wide screen: a 480 px column on the right, or the bottom
   * half of the screen. Below `mobileBreakpoint` it is full screen either way.
   *
   * @defaultValue `'right'`
   */
  readonly rowDetailPosition?: 'right' | 'bottom';
  /** The detail panel's heading. Defaults to the row's value in the card title column. */
  readonly rowDetailTitle?: (row: TData) => ReactNode;
  /**
   * The open row's id, as `getRowId` gives it, or `null` for a closed panel. Leave it out and the
   * panel keeps its own state. Set, it opens, moves or closes the panel whenever it changes, so
   * the panel can follow a route such as `/users/42`. The panel's own moves (a click, J and K,
   * Escape, a filter change) are reported through `onRowDetailChange`, for the app to write
   * back.
   *
   * An id not on the current page opens on `rowDetailRow` when that is given, else as soon as
   * the row appears on the page.
   */
  readonly rowDetailId?: string | null;
  /**
   * The record for a `rowDetailId` that is not on the current page, such as a deep link to a
   * row on page 3 or one the filters hide, fetched by the app. The panel shows it with a `-` in
   * place of its place in the list, and does not step from it.
   */
  readonly rowDetailRow?: TData;
  /**
   * Called when the open row changes: a click or a row action opens one, a step moves to
   * another, Escape, the close button or a filter, search, sort or tab change closes it
   * (`null, null`). Not called for a change `rowDetailId` made.
   */
  readonly onRowDetailChange?: (id: string | null, row: TData | null) => void;

  // Accessibility
  /**
   * Accessible name for the table, announced when a screen reader enters it. Always set it:
   * a page with two tables that are both called "table" is not navigable. Name the content
   * ("Orders"), not the widget.
   */
  readonly ariaLabel?: string;
}

// ============================================================================
// CONTEXT TYPES
// ============================================================================

/** DataTable context value */
/**
 * What the table passes to whatever renders a confirmation, and the props of the exported
 * `ConfirmDialog`. One type for both: the built-in dialog and a replacement are the same
 * contract, which is what makes swapping one for the other a substitution.
 *
 * A replacement has to honour three things or bulk actions break: call `onConfirm` on
 * confirm and `onClose` on dismissal, await `onConfirm` (it returns a promise while the
 * action runs), and stay closed while `open` is false. `isLoading` is true for the length
 * of the action; blocking dismissal during it is the polite behaviour but not required.
 */
export interface DataTableConfirmProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly onConfirm: () => void | Promise<void>;
  readonly title: string;
  readonly message: string;
  readonly confirmLabel?: string;
  readonly cancelLabel?: string;
  readonly confirmColor?: 'primary' | 'error' | 'warning' | 'success';
  readonly isLoading?: boolean;
}

/** Components the consumer supplies in place of the table's own. See {@link DataTableProps.slots}. */
export interface DataTableSlots {
  readonly confirmDialog?: ComponentType<DataTableConfirmProps>;
}

/** dayjs format strings for the date filter. See {@link DataTableProps.dateFormats}. */
export interface DataTableDateFormats {
  /** What the picker shows and parses. @defaultValue `'DD/MM/YYYY'` */
  readonly display?: string;
  /** What lands in filter state, and so in the request. @defaultValue `'YYYY-MM-DD'` */
  readonly value?: string;
}

/** Inline editing slice of table context. Shared with the granular editing provider. */
export interface TableEditingContextValue<TData extends RowData> {
  readonly editingRowId: string | null;
  readonly editingData: Partial<TData>;
  readonly isEditing: (rowId: string) => boolean;
  readonly startEdit: (row: Row<DataTableFeatures, TData>) => void;
  readonly cancelEdit: () => void;
  readonly saveEdit: () => Promise<void>;
  readonly updateEditField: (field: keyof TData, value: unknown) => void;
  readonly isSaving: boolean;
  readonly editError: string | null;
}

export interface DataTableContextValue<TData extends RowData> extends TableEditingContextValue<TData> {
  readonly table: ReactTable<DataTableFeatures, TData>;
  readonly density: TableDensity;
  readonly setDensity: (density: TableDensity) => void;
  readonly isMobile: boolean;
  /** Current row selection state - used to trigger re-renders when selection changes */
  readonly rowSelection?: Record<string, boolean>;
  /** Current pagination state - used to trigger re-renders */
  readonly pagination?: {pageIndex: number; pageSize: number};
  /** Current sorting state - used to trigger re-renders */
  readonly sorting?: Array<{id: string; desc: boolean}>;
  /** Current expanded state - used to trigger re-renders when row expansion changes */
  readonly expanded?: Record<string, boolean> | boolean;
  /** Current column visibility state - used to trigger re-renders when visibility changes */
  readonly columnVisibility?: ColumnVisibilityState;
  /** Counter that increments when data changes - used to trigger row recomputation */
  readonly dataVersion?: number;
}

// ============================================================================
// HOOK RETURN TYPES
// ============================================================================

/** useServerSidePagination options */
export interface UseServerSidePaginationOptions<TData> {
  readonly queryKey: readonly unknown[];
  /**
   * Receives whatever `transformers.transformParams` produced, or the raw
   * `ServerSideParams` when no transformer is configured.
   */
  readonly queryFn: (params: ServerSideParams | Record<string, unknown>) => Promise<ServerSideResponse<TData>>;
  readonly initialPageSize?: number;
  readonly initialPageIndex?: number;
  readonly initialSorting?: SortingState;
  readonly initialFilters?: ColumnFiltersState;
  readonly initialGlobalFilter?: string;
  /**
   * The table's columns, so each filter is sent with the operator its control means (see
   * `filterConfig.operator`). Only `id` and `filterConfig` are read.
   *
   * Without it the operator is read off the value: text is `contains`, a number or a yes/no
   * is `equals`, a range is `between`, any other list is `in`. That cannot tell a dropdown's
   * value from typed text, so a `select` filter goes out as `contains`.
   */
  readonly columns?: readonly {
    readonly id: string;
    readonly filterConfig?: Pick<ColumnFilterConfig, 'type' | 'operator'>;
  }[];
  readonly transformers?: ServerSideTransformers<TData>;
  readonly enabled?: boolean;
  readonly staleTime?: number;
  readonly debounceMs?: number;
}

/** useServerSidePagination return type */
export interface UseServerSidePaginationReturn<TData> {
  // Data
  readonly data: TData[];
  readonly totalRows: number;
  readonly totalPages: number;

  // Loading states
  readonly isLoading: boolean;
  readonly isFetching: boolean;
  readonly isError: boolean;
  readonly error: string | null;

  // State
  readonly pagination: PaginationState;
  readonly sorting: SortingState;
  readonly columnFilters: ColumnFiltersState;
  readonly globalFilter: string;

  // Handlers
  readonly setPagination: (pagination: PaginationState | ((prev: PaginationState) => PaginationState)) => void;
  readonly setSorting: (sorting: SortingState) => void;
  readonly setColumnFilters: (filters: ColumnFiltersState) => void;
  readonly setGlobalFilter: (value: string) => void;
  /**
   * Pass straight to `<DataTable onServerStateChange={...} />`. This is the one wire between
   * the two: the table reports all four slices at once and this applies them.
   *
   * The per-slice setters above are for a page driving the table from its own controls (a
   * tab strip, a date range outside the table). Do not use both for the same slice.
   */
  readonly onServerStateChange: (state: ServerTableState) => void;
  readonly resetFilters: () => void;

  // Actions
  readonly refetch: () => void;
}

/** useInlineEdit options */
export interface UseInlineEditOptions<TData> {
  readonly onSave: (rowId: string, data: Partial<TData>) => Promise<void>;
  readonly onError?: (error: Error, rowId: string) => void;
  readonly onSuccess?: (rowId: string) => void;
}

/** useInlineEdit return type */
export interface UseInlineEditReturn<TData extends RowData> {
  readonly editingRowId: string | null;
  readonly editingData: Partial<TData>;
  readonly isEditing: (rowId: string) => boolean;
  readonly isSaving: boolean;
  readonly error: string | null;
  readonly startEdit: (row: Row<DataTableFeatures, TData>) => void;
  readonly cancelEdit: () => void;
  readonly updateField: (field: keyof TData, value: unknown) => void;
  readonly saveEdit: () => Promise<void>;
  readonly clearError: () => void;
}

/** useColumnOrdering return type */
export interface UseColumnOrderingReturn {
  readonly draggedColumn: string | null;
  readonly dragOverColumn: string | null;
  readonly isDragging: boolean;
  readonly handleDragStart: (columnId: string) => void;
  readonly handleDragOver: (columnId: string) => void;
  readonly handleDragEnd: (dropEffect?: string) => void;
  readonly handleDragCancel: () => void;
  /** Move `columnId` to the current position of `targetId`. Used by drag-drop and keyboard reordering. */
  readonly moveColumn: (columnId: string, targetId: string) => void;
}

// ============================================================================
// UTILITY TYPES
// ============================================================================

/** Props for filter components */
export interface FilterComponentProps<TData extends RowData = RowData> {
  readonly column: Column<DataTableFeatures, TData>;
  readonly table: ReactTable<DataTableFeatures, TData>;
}

/** Props for cell components */
export interface CellComponentProps<TData extends RowData, TValue = unknown> {
  readonly cell: Cell<DataTableFeatures, TData, TValue>;
  readonly row: Row<DataTableFeatures, TData>;
  readonly column: Column<DataTableFeatures, TData, TValue>;
  readonly table: Table<DataTableFeatures, TData>;
  readonly isEditing?: boolean;
}

/** Density config for styling */
export interface DensityConfig {
  readonly rowHeight: number;
  readonly cellPadding: string;
  readonly fontSize: string;
}

/** Density configurations */
export const DENSITY_CONFIG: Record<TableDensity, DensityConfig> = {
  compact: {
    rowHeight: 36,
    cellPadding: '4px 8px',
    fontSize: '0.75rem',
  },
  comfortable: {
    rowHeight: 52,
    cellPadding: '10px 14px',
    fontSize: '0.8125rem',
  },
  spacious: {
    rowHeight: 64,
    cellPadding: '14px 18px',
    fontSize: '0.875rem',
  },
};

/** Default page size options */
export const DEFAULT_PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;

/** Default page size */
export const DEFAULT_PAGE_SIZE = 50;

/** Virtualization threshold (rows) */
export const VIRTUALIZATION_THRESHOLD = 100;
