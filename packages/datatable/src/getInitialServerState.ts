import {isDevelopment} from './isDevelopment';
import {getViewsStorageKey, getTableStateStorageKey} from './storage/storageKey';
import {
  DEFAULT_PAGE_SIZE,
  type DataTableColumnDef,
  type PersistedTableState,
  type RowData,
  type ServerTableState,
} from './types';
import {resolveInitialState, type StateLayer} from './url/resolveInitialState';
import {ownedKeys, parseTableSearch, urlFilterColumns, type ParsedTableSearch} from './url/searchCodec';
import {readDeviceRecord} from './views/deviceRecord';
import {readLocalViews} from './views/localViewStore';

/** A persisted page index/size is only honored when it's a finite, non-negative number. */
function safePageIndex(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : undefined;
}

function safePageSize(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : undefined;
}

/**
 * A stored list of sorts or filters, keeping only the entries that name a column. Storage can hold
 * anything a user or an older build put there, and an entry without an id cannot be matched to one.
 */
function safeEntries<T extends {readonly id: string}>(value: unknown): T[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return value.filter(
    (entry): entry is T =>
      typeof entry === 'object' && entry !== null && typeof (entry as {id?: unknown}).id === 'string',
  );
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
      sorting: safeEntries(persisted.sorting),
      columnFilters: safeEntries(persisted.columnFilters),
      globalFilter: typeof persisted.globalFilter === 'string' ? persisted.globalFilter : undefined,
    };
  } catch {
    return null;
  }
}

/**
 * With views on, the tab the table opens on: the local store's default view, else the last active
 * tab. When the URL decides, the last active tab only, since the table reads the URL over the tab
 * in front: what the URL keeps on the device or has no key for comes from there. Always at page 1,
 * since a view holds no page.
 */
function readView(tableId: string | undefined, urlDecides: boolean): StateLayer | null {
  if (!tableId) return null;
  try {
    const localDefault = urlDecides
      ? undefined
      : readLocalViews(localStorage, tableId).find(({isDefault}) => isDefault);
    const record = readDeviceRecord(JSON.parse(localStorage.getItem(getViewsStorageKey(tableId)) ?? 'null'));
    const tabOf = (id: string | undefined) => record?.tabs.find((tab) => tab.id === id)?.state;
    // A default already open keeps this device's changes to it, as the table does.
    const state = localDefault ? (tabOf(localDefault.id) ?? localDefault.state) : tabOf(record?.activeId);
    if (!state) return null;
    const {sorting, columnFilters, globalFilter, pageSize} = state;
    return {sorting, columnFilters, globalFilter, pageSize, pageIndex: 0};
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
    /**
     * The table has `views`. The seed then starts from the tab the table will open on. A remote
     * `viewStore`'s default view cannot be read here, so on a new device the first query may
     * differ from the one the table settles on. Pass `columns` too, so a view's sort or filter on a
     * column the table no longer has is dropped, as the table drops it.
     */
    readonly views?: boolean;
  },
): ServerTableState {
  const defaults: ServerTableState = {
    pagination: partialDefaults.pagination ?? {pageIndex: 0, pageSize: DEFAULT_PAGE_SIZE},
    sorting: partialDefaults.sorting ?? [],
    columnFilters: partialDefaults.columnFilters ?? [],
    globalFilter: partialDefaults.globalFilter ?? '',
  };
  const url = readUrl(options?.search, options?.columns, defaults);
  const view = options?.views ? readView(tableId, url !== undefined) : null;
  // A first visit with views on opens a tab seeded from the stored entry, at page 1.
  const stored = readStored(tableId);
  const below = options?.views && stored ? {...stored, pageIndex: 0} : stored;
  if (!url && !view && !below) return defaults;
  const resolved = resolveInitialState({
    url,
    view: view ?? undefined,
    stored: below,
    defaults,
    ownedFilterIds: new Set(urlFilterColumns(options?.columns ?? []).map(({id}) => id)),
  });
  return options?.views && options.columns ? withoutStaleColumns(resolved, options.columns) : resolved;
}

/** A tab opens without the sorts and filters of columns the table no longer has, as the table drops them. */
function withoutStaleColumns<TData extends RowData>(
  state: ServerTableState,
  columns: readonly DataTableColumnDef<TData>[],
): ServerTableState {
  const known = new Set(columns.map(({id}) => id));
  return {
    ...state,
    sorting: state.sorting.filter(({id}) => known.has(id)),
    columnFilters: state.columnFilters.filter(({id}) => known.has(id)),
  };
}
