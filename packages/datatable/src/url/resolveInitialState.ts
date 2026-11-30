import type {ColumnFiltersState, SortingState} from '@tanstack/react-table';

import type {ServerTableState} from '../types';
import {SEARCH_KEY, type ParsedTableSearch} from './searchCodec';

/** One source of state below the URL: a saved view, or the stored #1 entry. Any slice may be missing. */
export interface StateLayer {
  readonly sorting?: SortingState;
  readonly columnFilters?: ColumnFiltersState;
  readonly globalFilter?: string;
  readonly pageIndex?: number;
  readonly pageSize?: number;
}

export interface ResolveInitialStateInput {
  /** The parsed URL, only when it holds a key the table owns. Then it decides every slice. */
  readonly url?: ParsedTableSearch;
  /** The saved view the table opens on, below the URL and above the stored preferences. */
  readonly view?: StateLayer;
  /** The stored entry (#1), or the current state when a mounted table applies a URL. */
  readonly stored?: StateLayer | null;
  /** Column defaults and the `initial*` props. */
  readonly defaults: ServerTableState;
  /** The columns whose filter has a URL key. The URL decides those; the layers below decide the rest. */
  readonly ownedFilterIds: ReadonlySet<string>;
}

/**
 * The state a table starts from: the URL if it holds any of the table's keys, then the
 * default view, then the stored entry, then the defaults. When the URL decides, a key it
 * does not hold means that slice's default, except a kept-locally (`~`) key, which comes
 * from the view or the stored entry and is dropped when neither has it.
 */
export function resolveInitialState({
  url,
  view,
  stored,
  defaults,
  ownedFilterIds,
}: ResolveInitialStateInput): ServerTableState {
  const below = <K extends keyof StateLayer>(key: K): StateLayer[K] => view?.[key] ?? stored?.[key];

  if (!url) {
    return {
      pagination: {
        pageIndex: below('pageIndex') ?? defaults.pagination.pageIndex,
        pageSize: below('pageSize') ?? defaults.pagination.pageSize,
      },
      sorting: below('sorting') ?? defaults.sorting,
      columnFilters: below('columnFilters') ?? defaults.columnFilters,
      globalFilter: below('globalFilter') ?? defaults.globalFilter,
    };
  }

  const keptLocal = new Set(url.keptLocal);
  const belowFilters = below('columnFilters');
  // Filters the URL has no key for stay with the layers below, as they would without a URL.
  const unowned = (belowFilters ?? defaults.columnFilters).filter(({id}) => !ownedFilterIds.has(id));
  const kept = (belowFilters ?? []).filter(({id}) => ownedFilterIds.has(id) && keptLocal.has(id));

  return {
    pagination: url.state.pagination ?? {pageIndex: 0, pageSize: defaults.pagination.pageSize},
    sorting: url.state.sorting ?? defaults.sorting,
    columnFilters: [...(url.state.columnFilters ?? []), ...kept, ...unowned],
    globalFilter: keptLocal.has(SEARCH_KEY) ? (below('globalFilter') ?? '') : (url.state.globalFilter ?? ''),
  };
}
