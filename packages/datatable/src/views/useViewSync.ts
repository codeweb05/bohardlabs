import type {RowSelectionState} from '@tanstack/react-table';
import {type RefObject, useEffect, useRef} from 'react';

import type {RowData} from '../types';
import type {ChangeSource, TableSnapshot} from '../useDataTableState';
import type {SavedViews} from './useSavedViews';
import {toViewState, type LiveViewState, type ViewOptions} from './viewState';

/** The parts of the table state the sync reads and drives. */
interface SyncedTable extends Omit<LiveViewState, 'pagination'> {
  readonly internalPagination: LiveViewState['pagination'];
  readonly rowSelection: RowSelectionState;
  /** Who made the last server-facing change. A `'url'` one is back, forward or a link. */
  readonly lastChangeSource: {readonly current: ChangeSource};
  readonly applySnapshot: (snapshot: TableSnapshot, options: {readonly source: Exclude<ChangeSource, 'user'>}) => void;
  readonly handleRowSelectionChange: (selection: RowSelectionState) => void;
}

/**
 * Mirrors the live table into the tab in front, so every change the user makes lands in the view
 * (and, for a stored one, reaches the store after the autosave delay). The other way, it points
 * `applyRef` at the table: a view brought to the front lands in one commit, at page 1, with the
 * selection cleared, as a replace in the URL. That state is not a change, so it is not mirrored back.
 * Back and forward are not edits either: they bring the tab holding the URL to the front.
 */
export function useViewSync<TData extends RowData>(
  views: SavedViews | null,
  table: SyncedTable,
  options: ViewOptions<TData>,
  applyRef: RefObject<((snapshot: Required<TableSnapshot>) => void) | null>,
): void {
  // The last state mirrored or applied, as JSON. `null` until the first render has been seen.
  const last = useRef<string | null>(null);
  const {internalPagination: pagination, sorting, columnFilters, globalFilter} = table;
  const {columnOrder, columnPinning, columnVisibility, columnSizing} = table;

  useEffect(() => {
    applyRef.current = (snapshot) => {
      last.current = JSON.stringify(toViewState(snapshot, options));
      table.applySnapshot(snapshot, {source: 'view'});
      if (Object.keys(table.rowSelection).length > 0) table.handleRowSelectionChange({});
    };
  });

  useEffect(() => {
    if (!views) return;
    const live = {
      pagination,
      sorting,
      columnFilters,
      globalFilter,
      columnOrder,
      columnPinning,
      columnVisibility,
      columnSizing,
    };
    const state = toViewState(live, options);
    const key = JSON.stringify(state);
    if (key === last.current) return;
    const first = last.current === null;
    last.current = key;
    // The table mounted showing the tab in front, so there is nothing to write yet.
    if (first) return;
    // History is not an edit: it finds the tab that holds the URL rather than overwriting this one.
    if (table.lastChangeSource.current === 'url') views.follow(state, pagination.pageIndex);
    else views.dispatch({type: 'update', id: views.record.activeId, state});
  });
}
