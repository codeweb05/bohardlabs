import type {ColumnFiltersState, PaginationState, SortingState} from '@tanstack/react-table';

import {
  DEFAULT_PAGE_SIZE,
  type ColumnFilterConfig,
  type DataTableColumnDef,
  type RowData,
  type ServerTableState,
} from '../types';
import {decodeFilter, encodeFilter} from './filterCodec';

export interface TableSearchOptions<TData extends RowData> {
  /** The same columns the table gets. Only filterable columns with a `filterConfig.type` get a key. */
  readonly columns: readonly DataTableColumnDef<TData>[];
  /** What "unchanged" means: a value equal to its default is left out of the URL. */
  readonly defaults?: {
    readonly sorting?: SortingState;
    readonly pageSize?: number;
  };
}

export interface ParsedTableSearch {
  /** Only the slices the params actually set. A missing key is absent here, not defaulted. */
  readonly state: Partial<ServerTableState>;
  /** Keys whose value was the "kept locally" marker; the caller fills them from storage or a view. */
  readonly keptLocal: readonly string[];
  /** Keys that were present but unreadable, and why. Never thrown. */
  readonly ignored: readonly {readonly key: string; readonly reason: string}[];
}

/** The global search's key. */
export const SEARCH_KEY = 'q';
const SORT_KEY = 'sort';
export const PAGE_KEY = 'page';
const SIZE_KEY = 'size';

/** The keys the table owns whatever its columns are. A column with one of these ids gets no key. */
export const RESERVED_KEYS: ReadonlySet<string> = new Set([SEARCH_KEY, SORT_KEY, PAGE_KEY, SIZE_KEY]);

type UrlFilterColumn<TData extends RowData> = DataTableColumnDef<TData> & {
  readonly filterConfig: ColumnFilterConfig<TData>;
};

function hasUrlKey<TData extends RowData>(column: DataTableColumnDef<TData>): column is UrlFilterColumn<TData> {
  return column.enableFiltering !== false && column.filterConfig !== undefined && !RESERVED_KEYS.has(column.id);
}

/** The columns whose filter has a key in the URL: filterable, typed, and not named like a reserved key. */
export function urlFilterColumns<TData extends RowData>(
  columns: readonly DataTableColumnDef<TData>[],
): UrlFilterColumn<TData>[] {
  return columns.filter(hasUrlKey);
}

/** Every key the table reads and writes for these columns. Any other param belongs to the app. */
export function ownedKeys<TData extends RowData>(columns: readonly DataTableColumnDef<TData>[]): Set<string> {
  return new Set([...RESERVED_KEYS, ...urlFilterColumns(columns).map((column) => column.id)]);
}

/** Stands for a value that is set but kept on this device: too long for the URL, or not writable. */
const KEPT_LOCAL = '~';
const MAX_VALUE_LENGTH = 200;

/** The text as it goes in the URL: the marker when it is too long, a literal leading `~` escaped. */
function capped(text: string): string {
  if (text.length > MAX_VALUE_LENGTH) return KEPT_LOCAL;
  return /^\\*~/.test(text) ? `\\${text}` : text;
}

/** Undoes the escape `capped` adds: one backslash off a value that starts with backslashes and a `~`. */
function uncapped(raw: string): string {
  return /^\\+~/.test(raw) ? raw.slice(1) : raw;
}

function sortText(sorting: SortingState): string {
  return sorting.map(({id, desc}) => `${desc ? '-' : ''}${id}`).join(',');
}

function writeFilters<TData extends RowData>(
  params: URLSearchParams,
  columnFilters: ServerTableState['columnFilters'],
  columns: readonly DataTableColumnDef<TData>[],
): void {
  for (const column of urlFilterColumns(columns)) {
    const filter = columnFilters.find(({id}) => id === column.id);
    if (!filter) continue;
    const text = encodeFilter(column.filterConfig.type, filter.value);
    if (text !== undefined) params.set(column.id, capped(text));
    // A custom value JSON cannot hold is still set, so it stays on this device rather than vanishing.
    else if (column.filterConfig.type === 'custom' && filter.value !== undefined) params.set(column.id, KEPT_LOCAL);
  }
}

/** State to params. Pure; no `window`, no router. */
export function serializeTableSearch<TData extends RowData>(
  state: Partial<ServerTableState>,
  options: TableSearchOptions<TData>,
): URLSearchParams {
  const params = new URLSearchParams();
  if (state.globalFilter) params.set(SEARCH_KEY, capped(state.globalFilter));
  if (state.sorting) {
    const text = sortText(state.sorting);
    // An explicit "no sort" over a non-empty default is `sort=`, so it survives the trip.
    if (text !== sortText(options.defaults?.sorting ?? [])) params.set(SORT_KEY, text);
  }
  if (state.columnFilters) writeFilters(params, state.columnFilters, options.columns);
  if (state.pagination) {
    const {pageIndex, pageSize} = state.pagination;
    if (pageIndex > 0) params.set(PAGE_KEY, String(pageIndex + 1));
    if (pageSize !== (options.defaults?.pageSize ?? DEFAULT_PAGE_SIZE)) params.set(SIZE_KEY, String(pageSize));
  }
  return params;
}

type Ignored = {readonly key: string; readonly reason: string};

/** A page number or a page size: digits only, at least 1. */
function readCount(params: URLSearchParams, key: string, ignored: Ignored[]): number | undefined {
  const raw = params.get(key);
  if (raw === null) return undefined;
  const count = /^\d+$/.test(raw) ? Number(raw) : Number.NaN;
  if (Number.isSafeInteger(count) && count >= 1) return count;
  ignored.push({key, reason: 'not a whole number of at least 1'});
  return undefined;
}

function readSorting<TData extends RowData>(
  raw: string,
  columns: readonly DataTableColumnDef<TData>[],
  ignored: Ignored[],
): SortingState | undefined {
  if (raw === '') return [];
  const sorting: {id: string; desc: boolean}[] = [];
  for (const token of raw.split(',')) {
    const desc = token.startsWith('-');
    const id = desc ? token.slice(1) : token;
    const sortable = columns.some((column) => column.id === id && column.enableSorting !== false);
    if (!sortable) ignored.push({key: SORT_KEY, reason: `no sortable column "${id}"`});
    else if (sorting.some((entry) => entry.id === id)) ignored.push({key: SORT_KEY, reason: `"${id}" twice`});
    else sorting.push({id, desc});
  }
  return sorting.length > 0 ? sorting : undefined;
}

function readFilters<TData extends RowData>(
  params: URLSearchParams,
  columns: readonly DataTableColumnDef<TData>[],
  ignored: Ignored[],
  keptLocal: string[],
): ColumnFiltersState | undefined {
  const filters: {id: string; value: unknown}[] = [];
  for (const column of urlFilterColumns(columns)) {
    const raw = params.get(column.id);
    if (raw === null) continue;
    if (raw === KEPT_LOCAL) {
      keptLocal.push(column.id);
      continue;
    }
    const {value, problems} = decodeFilter(column.filterConfig.type, uncapped(raw), column.filterConfig.options);
    for (const reason of problems) ignored.push({key: column.id, reason});
    if (value !== undefined) filters.push({id: column.id, value});
  }
  return filters.length > 0 ? filters : undefined;
}

/** Params to state. Pure, total: any input returns a result, nothing throws. */
export function parseTableSearch<TData extends RowData>(
  params: URLSearchParams,
  options: TableSearchOptions<TData>,
): ParsedTableSearch {
  const ignored: Ignored[] = [];
  const keptLocal: string[] = [];
  const state: {-readonly [K in keyof ServerTableState]?: ServerTableState[K]} = {};

  const search = params.get(SEARCH_KEY);
  if (search === KEPT_LOCAL) keptLocal.push(SEARCH_KEY);
  else if (search !== null) state.globalFilter = uncapped(search);

  const sort = params.get(SORT_KEY);
  const sorting = sort === null ? undefined : readSorting(sort, options.columns, ignored);
  if (sorting) state.sorting = sorting;

  const columnFilters = readFilters(params, options.columns, ignored, keptLocal);
  if (columnFilters) state.columnFilters = columnFilters;

  const page = readCount(params, PAGE_KEY, ignored);
  const size = readCount(params, SIZE_KEY, ignored);
  if (page !== undefined || size !== undefined) {
    const pagination: PaginationState = {
      pageIndex: page === undefined ? 0 : page - 1,
      pageSize: size ?? options.defaults?.pageSize ?? DEFAULT_PAGE_SIZE,
    };
    state.pagination = pagination;
  }

  return {state, keptLocal, ignored};
}
