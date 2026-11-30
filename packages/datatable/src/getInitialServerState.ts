import {isDevelopment} from './isDevelopment';
import {getTableStateStorageKey} from './storage/storageKey';
import {
  DEFAULT_PAGE_SIZE,
  type DataTableColumnDef,
  type PersistedTableState,
  type RowData,
  type ServerTableState,
} from './types';
import {resolveInitialState, type StateLayer} from './url/resolveInitialState';
import {ownedKeys, parseTableSearch, urlFilterColumns, type ParsedTableSearch} from './url/searchCodec';

/** A persisted page index/size is only honored when it's a finite, non-negative number. */
function safePageIndex(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : undefined;
}

function safePageSize(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : undefined;
}

function safeArray<T>(value: T[] | undefined): T[] | undefined {
  return Array.isArray(value) ? value : undefined;
}

/** The stored entry, with every slice that is missing or malformed left out. */
function readStored(tableId: string | undefined): StateLayer | null {
  if (!tableId) return null;
  try {
    const stored = localStorage.getItem(getTableStateStorageKey(tableId));
    if (!stored) return null;

    const persisted = JSON.parse(stored) as PersistedTableState;
    return {
      pageIndex: safePageIndex(persisted.pageIndex),
      pageSize: safePageSize(persisted.pageSize),
      sorting: safeArray(persisted.sorting),
      columnFilters: safeArray(persisted.columnFilters),
      globalFilter: typeof persisted.globalFilter === 'string' ? persisted.globalFilter : undefined,
    };
  } catch {
    return null;
  }
}

/** The parsed URL, only when it holds one of the table's keys, as the table itself reads it. */
function readUrl<TData extends RowData>(
  search: URLSearchParams | undefined,
  columns: readonly DataTableColumnDef<TData>[] | undefined,
  defaults: ServerTableState,
): ParsedTableSearch | undefined {
  if (!search) return undefined;
  if (!columns) {
    if (isDevelopment()) {
      console.warn('[DataTable] getInitialServerState was given a search but no columns, so it ignored the URL.');
    }
    return undefined;
  }
  const owned = ownedKeys(columns);
  if (![...search.keys()].some((key) => owned.has(key))) return undefined;
  return parseTableSearch(search, {
    columns,
    defaults: {sorting: defaults.sorting, pageSize: defaults.pagination.pageSize},
  });
}

/**
 * Synchronously resolve a table's initial server state (pagination/sorting/filters)
 * from the URL and its persisted localStorage entry, falling back to the provided defaults.
 *
 * Page hooks use this to SEED their `serverState` so the list query is built with the
 * correct (persisted) params on the very first render — before the DataTable mounts and
 * emits `onServerStateChange`. That makes cached data available on the first paint, which
 * is required for TanStack Router scroll restoration to land on the saved position after a
 * back-navigation (an empty/loading first render collapses the scroll container and the
 * router restores against a too-short page). It also means the DataTable's later mount
 * emit carries identical values, so no second fetch fires.
 *
 * With `urlState` on the table, pass the same URL as `search` and the table's `columns`. A
 * search holding any of the table's keys then decides every slice, exactly as the table
 * reads it on mount. A search without `columns` is ignored, since filters cannot be parsed
 * without them.
 *
 * A slice missing from `defaults` starts empty, at page 1 of `DEFAULT_PAGE_SIZE`.
 */
export function getInitialServerState<TData extends RowData = RowData>(
  tableId: string | undefined,
  partialDefaults: Partial<ServerTableState>,
  options?: {
    /** The URL's search params, from the same place the table's `urlState` adapter reads. */
    readonly search?: URLSearchParams;
    /** The table's columns. Required for `search` to be read. */
    readonly columns?: readonly DataTableColumnDef<TData>[];
  },
): ServerTableState {
  const defaults: ServerTableState = {
    pagination: partialDefaults.pagination ?? {pageIndex: 0, pageSize: DEFAULT_PAGE_SIZE},
    sorting: partialDefaults.sorting ?? [],
    columnFilters: partialDefaults.columnFilters ?? [],
    globalFilter: partialDefaults.globalFilter ?? '',
  };
  const url = readUrl(options?.search, options?.columns, defaults);
  const stored = readStored(tableId);
  if (!url && !stored) return defaults;
  return resolveInitialState({
    url,
    stored,
    defaults,
    ownedFilterIds: new Set(urlFilterColumns(options?.columns ?? []).map(({id}) => id)),
  });
}
