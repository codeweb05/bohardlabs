import type {
  ColumnFiltersState,
  ColumnOrderState,
  ColumnPinningState,
  ColumnSizingState,
  ColumnVisibilityState,
  PaginationState,
  SortingState,
} from '@tanstack/react-table';

import {dropStaleColumns, readPinning, toColumnPreferences, type ColumnLayout} from '../storage/preferences';
import type {DataTableColumnDef, RowData, SavedViewState, ServerTableState} from '../types';
import {serializeTableSearch} from '../url/searchCodec';
import type {TableSnapshot} from '../useDataTableState';

/** The slices of the live table a view is made from. */
export interface LiveViewState {
  readonly pagination: PaginationState;
  readonly sorting: SortingState;
  readonly columnFilters: ColumnFiltersState;
  readonly globalFilter: string;
  readonly columnOrder: ColumnOrderState;
  readonly columnPinning: ColumnPinningState;
  readonly columnVisibility: ColumnVisibilityState;
  readonly columnSizing: ColumnSizingState;
}

/** What a view is measured against: the table's columns and the defaults it was given. */
export interface ViewOptions<TData extends RowData> {
  readonly columns: readonly DataTableColumnDef<TData>[];
  readonly defaults: {
    readonly sorting: SortingState;
    readonly pageSize: number;
    readonly layout: ColumnLayout;
  };
}

/** The live table as a view: the server-facing slices, and the layout as preferences only. */
export function toViewState<TData extends RowData>(live: LiveViewState, options: ViewOptions<TData>): SavedViewState {
  const {columnOrder, columnPinning, columnVisibility} = toColumnPreferences(live, options.defaults.layout);
  return {
    version: 1,
    sorting: live.sorting,
    columnFilters: live.columnFilters,
    globalFilter: live.globalFilter,
    pageSize: live.pagination.pageSize,
    // Left out rather than `undefined`, so the state is the same before and after a JSON round trip.
    ...(columnOrder && {columnOrder}),
    ...(columnPinning && {columnPinning}),
    ...(columnVisibility && Object.keys(columnVisibility).length > 0 && {columnVisibility}),
    ...(Object.keys(live.columnSizing).length > 0 && {columnSizing: live.columnSizing}),
  };
}

/** A view as a whole table state, at page 1, without the columns the table no longer has. */
export function fromViewState<TData extends RowData>(
  view: SavedViewState,
  options: ViewOptions<TData>,
): Required<TableSnapshot> {
  const columnIds = options.columns.map(({id}) => id);
  const known = new Set(columnIds);
  const {layout} = options.defaults;
  const clean = dropStaleColumns(view, columnIds);
  return {
    pagination: {pageIndex: 0, pageSize: view.pageSize},
    sorting: view.sorting.filter(({id}) => known.has(id)),
    columnFilters: view.columnFilters.filter(({id}) => known.has(id)),
    globalFilter: view.globalFilter,
    columnOrder: clean.columnOrder ?? layout.columnOrder,
    columnPinning: clean.columnPinning ?? layout.columnPinning,
    columnVisibility: {...layout.columnVisibility, ...clean.columnVisibility},
    columnSizing: clean.columnSizing ?? {},
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isRecordOf<TValue>(
  value: unknown,
  isValue: (item: unknown) => item is TValue,
): value is Record<string, TValue> {
  return isRecord(value) && Object.values(value).every(isValue);
}

const isBoolean = (value: unknown): value is boolean => typeof value === 'boolean';
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

function isSorting(value: unknown): value is SortingState {
  return (
    Array.isArray(value) &&
    value.every((entry) => isRecord(entry) && typeof entry.id === 'string' && isBoolean(entry.desc))
  );
}

function isFilters(value: unknown): value is ColumnFiltersState {
  return Array.isArray(value) && value.every((entry) => isRecord(entry) && typeof entry.id === 'string');
}

/**
 * A stored view state, or `null` when it is not one this build can read. Never throws: the value
 * comes from storage or a backend, and a bad one must not take the table down.
 */
export function readViewState(value: unknown): SavedViewState | null {
  if (!isRecord(value) || value.version !== 1) return null;
  const {sorting, columnFilters, globalFilter, pageSize, columnOrder, columnVisibility, columnSizing} = value;
  if (!isSorting(sorting) || !isFilters(columnFilters) || typeof globalFilter !== 'string') return null;
  if (typeof pageSize !== 'number' || !Number.isInteger(pageSize) || pageSize < 1) return null;
  if (columnOrder !== undefined && !isStringList(columnOrder)) return null;
  if (columnVisibility !== undefined && !isRecordOf(columnVisibility, isBoolean)) return null;
  if (columnSizing !== undefined && !isRecordOf(columnSizing, isNumber)) return null;
  const columnPinning = value.columnPinning === undefined ? undefined : readPinning(value.columnPinning);
  if (columnPinning === null) return null;
  return {
    version: 1,
    sorting,
    columnFilters,
    globalFilter,
    pageSize,
    ...(columnOrder && {columnOrder}),
    ...(columnVisibility && {columnVisibility}),
    ...(columnSizing && {columnSizing}),
    ...(columnPinning && {columnPinning}),
  };
}

/**
 * The state as the URL would carry it, page left out, in key order. Two states with the same key
 * show the same rows, so a URL can be matched to the tab it came from.
 */
export function viewKey<TData extends RowData>(state: Partial<ServerTableState>, options: ViewOptions<TData>): string {
  const params = serializeTableSearch(
    {...state, pagination: state.pagination && {...state.pagination, pageIndex: 0}},
    {columns: options.columns, defaults: options.defaults},
  );
  params.sort();
  return params.toString();
}
