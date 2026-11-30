import type {ColumnFiltersState, PaginationState, SortingState} from '@tanstack/react-table';
import {useEffect, useRef, useState} from 'react';

import {isDevelopment} from '../isDevelopment';
import {type DataTableUrlState, type RowData, type ServerTableState} from '../types';
import type {ChangeSource, TableSnapshot} from '../useDataTableState';
import {resolveInitialState} from './resolveInitialState';
import {
  ownedKeys,
  PAGE_KEY,
  parseTableSearch,
  RESERVED_KEYS,
  SEARCH_KEY,
  serializeTableSearch,
  urlFilterColumns,
  type ParsedTableSearch,
  type TableSearchOptions,
} from './searchCodec';

/** What the table read from the URL on mount, for `useDataTableState` to seed from. */
export interface InitialUrl {
  /** The parsed URL, or `undefined` when it holds none of the table's keys and so decides nothing. */
  readonly search: ParsedTableSearch | undefined;
  /** The columns whose filter has a URL key. */
  readonly ownedFilterIds: ReadonlySet<string>;
}

/** The URL's params with the table's own keys replaced by `table`, the app's params first and untouched. */
function mergeParams(current: URLSearchParams, owned: ReadonlySet<string>, table: URLSearchParams): URLSearchParams {
  const merged = new URLSearchParams([...current].filter(([key]) => !owned.has(key)));
  for (const [key, value] of table) merged.append(key, value);
  return merged;
}

/** One `console.warn` per distinct key and reason. */
function warnIgnored(ignored: ParsedTableSearch['ignored']): void {
  const seen = new Set<string>();
  for (const {key, reason} of ignored) {
    const message = `[DataTable] Ignored the URL param "${key}": ${reason}.`;
    if (seen.has(message)) continue;
    seen.add(message);
    console.warn(message);
  }
}

/** A filterable column named like a reserved key gets no URL key. Its filter still works. */
function warnReservedIds<TData extends RowData>(columns: TableSearchOptions<TData>['columns']): void {
  for (const column of columns) {
    if (column.filterConfig === undefined || column.enableFiltering === false || !RESERVED_KEYS.has(column.id))
      continue;
    console.warn(
      `[DataTable] The column "${column.id}" has the id of a URL key the table reserves (${[...RESERVED_KEYS].join(', ')}), so its filter stays out of the URL.`,
    );
  }
}

/** Reads and parses the URL once, on the first render, before the table state is seeded. */
export function useInitialUrl<TData extends RowData>(
  urlState: DataTableUrlState | undefined,
  options: TableSearchOptions<TData>,
): InitialUrl | undefined {
  const [initial] = useState(() => {
    if (!urlState) return undefined;
    const params = urlState.read();
    const owned = ownedKeys(options.columns);
    return {
      search: [...params.keys()].some((key) => owned.has(key)) ? parseTableSearch(params, options) : undefined,
      ownedFilterIds: new Set(urlFilterColumns(options.columns).map(({id}) => id)),
    };
  });
  return initial;
}

/** The part of `useDataTableState` the URL reads from and applies to. */
export interface UrlTableState {
  readonly pagination: PaginationState;
  readonly sorting: SortingState;
  readonly columnFilters: ColumnFiltersState;
  readonly globalFilter: string;
  readonly lastChangeSource: {readonly current: ChangeSource};
  readonly applySnapshot: (snapshot: TableSnapshot, options: {readonly source: Exclude<ChangeSource, 'user'>}) => void;
}

/** The table always knows its own default sort and page size, so here they are required. */
type TableUrlOptions<TData extends RowData> = TableSearchOptions<TData> & {
  readonly defaults: {readonly sorting: SortingState; readonly pageSize: number};
};

export interface UseUrlStateOptions<TData extends RowData> {
  readonly urlState: DataTableUrlState | undefined;
  readonly options: TableUrlOptions<TData>;
  readonly initialUrl: InitialUrl | undefined;
  readonly table: UrlTableState;
}

/** What the hook remembers about the URL between signals. */
interface UrlMemory {
  /** The table's params as it last wrote or applied them. A read that matches is an echo. */
  lastOwned: string;
  /** The table's params in the URL at the last read. No adapter reads as empty. */
  lastRead: string;
}

/** The table's own params in `params`, as text, in the order they appear. */
function ownedText(params: URLSearchParams, owned: ReadonlySet<string>): string {
  return new URLSearchParams([...params].filter(([key]) => owned.has(key))).toString();
}

function withoutSearchAndPage(params: URLSearchParams): string {
  const rest = new URLSearchParams(params);
  rest.delete(SEARCH_KEY);
  rest.delete(PAGE_KEY);
  return rest.toString();
}

/** Only the search moved, with the page reset it brings. The URL records that as a replace. */
function isSearchOnly(previous: string, next: URLSearchParams): boolean {
  const before = new URLSearchParams(previous);
  return before.get(SEARCH_KEY) !== next.get(SEARCH_KEY) && withoutSearchAndPage(before) === withoutSearchAndPage(next);
}

function serverState({pagination, sorting, columnFilters, globalFilter}: UrlTableState): ServerTableState {
  return {pagination, sorting, columnFilters, globalFilter};
}

/** Puts the table's params into the URL, leaving the app's params as they are. */
function writeTable(
  adapter: DataTableUrlState,
  own: URLSearchParams,
  owned: ReadonlySet<string>,
  replace: boolean,
  memory: UrlMemory,
): void {
  memory.lastOwned = own.toString();
  const current = adapter.read();
  const next = mergeParams(current, owned, own);
  if (next.toString() !== current.toString()) adapter.write(next, {replace});
  memory.lastRead = ownedText(adapter.read(), owned);
}

/**
 * Called when the URL may have changed from outside: a `subscribe` notification or a new
 * adapter. An echo of the table's own write does nothing. A URL that has not moved since the
 * last read means the table's last write never reached it (an adapter that arrived after
 * mount, or hydration), so the table writes again. Anything else is back, forward or a link,
 * and is applied with every missing key at its default.
 */
function followUrl<TData extends RowData>(
  adapter: DataTableUrlState,
  table: UrlTableState,
  options: TableUrlOptions<TData>,
  memory: UrlMemory,
): void {
  const params = adapter.read();
  const owned = ownedKeys(options.columns);
  const text = ownedText(params, owned);
  const previousRead = memory.lastRead;
  memory.lastRead = text;
  if (text === memory.lastOwned) return;

  const current = serverState(table);
  if (text === previousRead) {
    writeTable(adapter, serializeTableSearch(current, options), owned, true, memory);
    return;
  }

  memory.lastOwned = text;
  const next = resolveInitialState({
    url: parseTableSearch(params, options),
    // The current state stands in for the stored entry: a kept-locally key keeps what the table has.
    stored: {
      sorting: current.sorting,
      columnFilters: current.columnFilters,
      globalFilter: current.globalFilter,
      pageIndex: current.pagination.pageIndex,
      pageSize: current.pagination.pageSize,
    },
    defaults: {
      pagination: {pageIndex: 0, pageSize: options.defaults.pageSize},
      sorting: options.defaults.sorting,
      columnFilters: [],
      globalFilter: '',
    },
    ownedFilterIds: new Set(urlFilterColumns(options.columns).map(({id}) => id)),
  });
  // A URL that spells the same state differently (`page=1`) is not a step.
  if (serializeTableSearch(next, options).toString() === serializeTableSearch(current, options).toString()) return;
  table.applySnapshot(next, {source: 'url'});
}

/**
 * Keeps the URL in step with the table. On mount it reports what it could not read and
 * writes the resolved state back as a replace, so defaults and junk leave the address bar
 * without a new history entry. After that a user change is a push, or a replace when only
 * the search moved, and back and forward are applied without being written back.
 */
export function useUrlState<TData extends RowData>({
  urlState,
  options,
  initialUrl,
  table,
}: UseUrlStateOptions<TData>): void {
  const {pagination, sorting, columnFilters, globalFilter, lastChangeSource} = table;
  const optionsRef = useRef(options);
  const hasNormalised = useRef(false);
  const memory = useRef<UrlMemory>({lastOwned: '', lastRead: ''});

  // The listener reads the latest table and options through these, so it can stay subscribed.
  // Columns can change after mount, and the codec needs the current ones.
  const latestTable = useRef(table);
  useEffect(() => {
    latestTable.current = table;
    optionsRef.current = options;
  });

  useEffect(() => {
    const own = serializeTableSearch({pagination, sorting, columnFilters, globalFilter}, optionsRef.current);
    if (!urlState) {
      // Without an adapter there is nothing to normalise; one that arrives later is followed.
      hasNormalised.current = true;
      memory.current.lastOwned = own.toString();
      return;
    }
    const owned = ownedKeys(optionsRef.current.columns);
    if (!hasNormalised.current) {
      hasNormalised.current = true;
      if (isDevelopment()) {
        warnReservedIds(optionsRef.current.columns);
        warnIgnored(initialUrl?.search?.ignored ?? []);
      }
      writeTable(urlState, own, owned, true, memory.current);
      return;
    }
    if (lastChangeSource.current === 'url' || own.toString() === memory.current.lastOwned) return;
    writeTable(urlState, own, owned, isSearchOnly(memory.current.lastOwned, own), memory.current);
  }, [urlState, initialUrl, lastChangeSource, pagination, sorting, columnFilters, globalFilter]);

  const adapterSeen = useRef(urlState);
  useEffect(() => {
    const changed = adapterSeen.current !== urlState;
    adapterSeen.current = urlState;
    if (!urlState) return undefined;
    const follow = () => followUrl(urlState, latestTable.current, optionsRef.current, memory.current);
    if (changed) follow();
    return urlState.subscribe?.(follow);
  }, [urlState]);
}
