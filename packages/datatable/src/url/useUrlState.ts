import type {ColumnFiltersState, PaginationState, SortingState} from '@tanstack/react-table';
import {useEffect, useRef, useState} from 'react';

import {isDevelopment} from '../isDevelopment';
import type {DataTableUrlState, RowData} from '../types';
import {
  ownedKeys,
  parseTableSearch,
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

/** The server-facing slices of the table state, as `useDataTableState` returns them. */
export interface UrlTableState {
  readonly pagination: PaginationState;
  readonly sorting: SortingState;
  readonly columnFilters: ColumnFiltersState;
  readonly globalFilter: string;
}

export interface UseUrlStateOptions<TData extends RowData> {
  readonly urlState: DataTableUrlState | undefined;
  readonly options: TableSearchOptions<TData>;
  readonly initialUrl: InitialUrl | undefined;
  readonly table: UrlTableState;
}

/**
 * Keeps the URL in step with the table. On mount it reports what it could not read and
 * writes the resolved state back as a replace, so defaults and junk leave the address bar
 * without a new history entry.
 */
export function useUrlState<TData extends RowData>({
  urlState,
  options,
  initialUrl,
  table,
}: UseUrlStateOptions<TData>): void {
  const {pagination, sorting, columnFilters, globalFilter} = table;
  const optionsRef = useRef(options);
  const hasNormalised = useRef(false);

  useEffect(() => {
    if (!urlState || hasNormalised.current) return;
    hasNormalised.current = true;
    if (isDevelopment()) warnIgnored(initialUrl?.search?.ignored ?? []);
    const current = urlState.read();
    const own = serializeTableSearch({pagination, sorting, columnFilters, globalFilter}, optionsRef.current);
    const next = mergeParams(current, ownedKeys(optionsRef.current.columns), own);
    if (next.toString() !== current.toString()) urlState.write(next, {replace: true});
  }, [urlState, initialUrl, pagination, sorting, columnFilters, globalFilter]);
}
