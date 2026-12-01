import type {
  ColumnFiltersState,
  ColumnOrderState,
  ColumnPinningState,
  ColumnSizingState,
  ExpandedState,
  PaginationState,
  RowSelectionState,
  SortingState,
  ColumnVisibilityState,
} from '@tanstack/react-table';
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';

import {useIdentityVersion} from './hooks/useIdentityVersion';
import {dropStaleColumns, PERSISTED_STATE_VERSION, toColumnPreferences} from './storage/preferences';
import type {PersistedTableState, ServerTableState, TableDensity} from './types';
import {resolveInitialState} from './url/resolveInitialState';
import type {InitialUrl} from './url/useUrlState';
import {useTableStatePersistence} from './useTableStatePersistence';

const NO_OWNED_FILTERS: ReadonlySet<string> = new Set();

/** A page index a host may hand in: a whole number, zero or more. Anything else is ignored. */
function isPageIndex(value: number | undefined): value is number {
  return value !== undefined && Number.isInteger(value) && value >= 0;
}

/**
 * Syncs persisted columnOrder/columnVisibility to parent callbacks on mount. Visibility is
 * reported resolved (defaults with the stored choices on top), since that is what renders.
 */
function syncPersistedColumnLayout(
  persistedState: Pick<PersistedTableState, 'columnOrder' | 'columnVisibility'>,
  columnVisibility: ColumnVisibilityState,
  onColumnOrderChange?: (order: ColumnOrderState) => void,
  onColumnVisibilityChange?: (visibility: ColumnVisibilityState) => void,
): void {
  if (persistedState.columnOrder && onColumnOrderChange && persistedState.columnOrder.length > 0) {
    onColumnOrderChange(persistedState.columnOrder);
  }
  if (persistedState.columnVisibility && onColumnVisibilityChange) {
    if (Object.keys(persistedState.columnVisibility).length > 0) {
      onColumnVisibilityChange(columnVisibility);
    }
  }
}

/**
 * A whole table state handed over after mount: the server-facing slices plus the column
 * layout. A slice left out stays as it is.
 */
export interface TableSnapshot extends Partial<ServerTableState> {
  readonly columnOrder?: ColumnOrderState;
  readonly columnVisibility?: ColumnVisibilityState;
  readonly columnSizing?: ColumnSizingState;
  readonly columnPinning?: ColumnPinningState;
}

/**
 * Where the last change came from. `'user'` is anything done in the table; `'url'` is
 * back/forward or a link, which must not be written back; `'view'` is a saved-view switch,
 * which the URL records as a replace.
 */
export type ChangeSource = 'user' | 'url' | 'view';

export interface UseDataTableStateOptions {
  readonly tableId?: string;

  // Pagination
  readonly initialPageSize: number;
  /** The page the host holds, zero-based. Set, the table moves to it whenever it changes. */
  readonly pageIndex?: number;
  /** Every page change the table made itself; none that `pageIndex` made. */
  readonly onPageIndexChange?: (pageIndex: number) => void;

  // Consolidated server-state callback ("DataTable owns the state" model):
  // the single way the parent observes pagination/sorting/filter changes.
  readonly onServerStateChange?: (state: ServerTableState) => void;

  // Sorting
  readonly initialSorting: SortingState;

  // Filtering
  readonly initialFilters: ColumnFiltersState;
  readonly initialGlobalFilter: string;

  // Columns
  readonly initialColumnOrder: ColumnOrderState;
  readonly initialColumnPinning: ColumnPinningState;
  /** Default visibility: `initialColumnVisibility` over the columns declared `hidden`. */
  readonly initialColumnVisibility: ColumnVisibilityState;
  /** The ids of the columns the table has. Stored layout for any other id is dropped on load. */
  readonly columnIds: readonly string[];
  readonly onColumnOrderChange?: (order: ColumnOrderState) => void;
  readonly onColumnVisibilityChange?: (visibility: ColumnVisibilityState) => void;

  // Selection
  readonly initialRowSelection: RowSelectionState;
  readonly onRowSelectionChange?: (selection: RowSelectionState) => void;
  readonly manualPagination: boolean;

  // Density
  readonly initialDensity: TableDensity;

  // Grouping
  readonly initialGrouping: readonly string[];

  // Data
  readonly data: readonly unknown[];

  /**
   * What the table read from the URL on mount, with `urlState`. The server-facing slices
   * then start from the URL ahead of the stored entry.
   */
  readonly initialUrl?: InitialUrl;

  /**
   * The saved view in front on mount, with `views`. It replaces the URL, the stored entry and the
   * `initial*` props for the server-facing slices and the column layout; density, wrapping and
   * grouping still come from the stored entry.
   */
  readonly initialView?: Required<TableSnapshot>;
}

export function useDataTableState(options: UseDataTableStateOptions) {
  const {
    tableId,
    initialPageSize,
    pageIndex,
    onPageIndexChange,
    onServerStateChange,
    initialSorting,
    initialFilters,
    initialGlobalFilter,
    initialColumnOrder,
    initialColumnPinning,
    initialColumnVisibility,
    columnIds,
    onColumnOrderChange,
    onColumnVisibilityChange,
    initialRowSelection,
    onRowSelectionChange,
    manualPagination,
    initialDensity,
    initialGrouping,
    data,
    initialUrl,
    initialView,
  } = options;

  // State persistence
  const {
    loadPersistedState,
    persistWholeState,
    clearPersistedState,
    isEnabled: isPersistenceEnabled,
  } = useTableStatePersistence(tableId);

  // Load persisted state once on mount
  const persistedState = useMemo<PersistedTableState | null>(() => {
    if (!isPersistenceEnabled) return null;
    const loaded = loadPersistedState();
    return loaded && dropStaleColumns(loaded, columnIds);
    // Once, not per `tableId` or column set: the state below is seeded from it only on mount,
    // so a reload here would sync a layout the table is not showing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPersistenceEnabled]); // oxlint-disable-line react/memo-dependencies
  // An entry from an earlier build holds the whole layout, defaults included. It is read as
  // preferences like any other, then written back once in the current shape.
  const migratesStoredState = persistedState !== null && persistedState.version !== PERSISTED_STATE_VERSION;

  // The server-facing slices: the URL when it holds any of the table's keys, then the stored
  // entry, then the `initial*` props. Without a URL this is the stored entry over the props.
  // A saved view already resolved all of that, the URL included.
  const [seed] = useState<ServerTableState>(
    () =>
      initialView ??
      resolveInitialState({
        url: initialUrl?.search,
        stored: persistedState,
        defaults: {
          pagination: {pageIndex: 0, pageSize: initialPageSize},
          sorting: initialSorting,
          columnFilters: initialFilters,
          globalFilter: initialGlobalFilter,
        },
        ownedFilterIds: initialUrl?.ownedFilterIds ?? NO_OWNED_FILTERS,
      }),
  );

  // Capture the true initial/default values on first mount so handleResetToDefault
  // always resets to defaults, even if the parent re-passes current state as props.
  const defaultFiltersRef = useRef(initialFilters);
  const defaultGlobalFilterRef = useRef(initialGlobalFilter);
  const defaultSortingRef = useRef(initialSorting);
  const defaultColumnOrderRef = useRef(initialColumnOrder);
  const defaultColumnPinningRef = useRef(initialColumnPinning);
  const defaultColumnVisibilityRef = useRef(initialColumnVisibility);
  const defaultDensityRef = useRef(initialDensity);
  const defaultPageSizeRef = useRef(initialPageSize);
  const defaultRowSelectionRef = useRef(initialRowSelection);
  const defaultGroupingRef = useRef(initialGrouping);

  // Track data changes with a version counter so TableBody recomputes rows
  const dataVersion = useIdentityVersion(data);

  // State declarations - use persisted values as defaults when available
  const [density, setDensity] = useState<TableDensity>(persistedState?.density ?? initialDensity);
  const [wrapCells, setWrapCells] = useState(persistedState?.wrapCells ?? false);
  const [sorting, setSortingInternal] = useState<SortingState>(seed.sorting);
  const [columnFilters, setColumnFiltersInternal] = useState<ColumnFiltersState>(seed.columnFilters);
  const [globalFilter, setGlobalFilterInternal] = useState<string>(seed.globalFilter);
  const [columnOrder, setColumnOrderInternal] = useState<ColumnOrderState>(
    initialView?.columnOrder ?? persistedState?.columnOrder ?? initialColumnOrder,
  );
  const [columnPinning, setColumnPinning] = useState<ColumnPinningState>(
    initialView?.columnPinning ?? persistedState?.columnPinning ?? initialColumnPinning,
  );
  const [columnSizing, setColumnSizing] = useState<ColumnSizingState>(
    initialView?.columnSizing ?? persistedState?.columnSizing ?? {},
  );
  // Stored visibility holds only the user's choices, so it lands on top of the defaults. A view's
  // is already resolved.
  const [columnVisibility, setColumnVisibilityInternal] = useState<ColumnVisibilityState>(
    () => initialView?.columnVisibility ?? {...initialColumnVisibility, ...persistedState?.columnVisibility},
  );
  const [rowSelection, setRowSelectionInternal] = useState<RowSelectionState>(initialRowSelection);
  const [expanded, setExpanded] = useState<ExpandedState>({});
  const [grouping, setGrouping] = useState<string[]>(persistedState?.grouping ?? [...initialGrouping]);

  // Pagination state. The table owns it, unless the host holds the page through `pageIndex`:
  // then the page starts there and moves whenever the prop does.
  const hostPageIndex = isPageIndex(pageIndex) ? pageIndex : undefined;
  const [internalPagination, setInternalPaginationRaw] = useState<PaginationState>(() =>
    hostPageIndex === undefined ? seed.pagination : {...seed.pagination, pageIndex: hostPageIndex},
  );
  // Adjusted during render, so the new page and whatever the host changed with it (its own
  // filters, say) reach `onServerStateChange` in one emit rather than two.
  const [shownHostPageIndex, setShownHostPageIndex] = useState(hostPageIndex);
  if (hostPageIndex !== shownHostPageIndex) {
    setShownHostPageIndex(hostPageIndex);
    if (hostPageIndex !== undefined && hostPageIndex !== internalPagination.pageIndex) {
      setInternalPaginationRaw({...internalPagination, pageIndex: hostPageIndex});
    }
  }

  const hasMounted = useRef(false);

  const pagination = internalPagination;

  // --- Refs that mirror current state, kept in sync via effects below.
  // Handlers read these refs (event-handler context) to resolve the next state
  // outside any setState updater function, so cross-component parent notifications
  // never run during render.
  const paginationRef = useRef(internalPagination);
  const sortingRef = useRef(sorting);
  const columnFiltersRef = useRef(columnFilters);
  const columnOrderRef = useRef(columnOrder);
  const rowSelectionRef = useRef(rowSelection);
  const columnVisibilityRef = useRef(columnVisibility);

  useEffect(() => {
    paginationRef.current = internalPagination;
  }, [internalPagination]);
  useEffect(() => {
    sortingRef.current = sorting;
  }, [sorting]);
  useEffect(() => {
    columnFiltersRef.current = columnFilters;
  }, [columnFilters]);
  useEffect(() => {
    columnOrderRef.current = columnOrder;
  }, [columnOrder]);
  useEffect(() => {
    rowSelectionRef.current = rowSelection;
  }, [rowSelection]);
  useEffect(() => {
    columnVisibilityRef.current = columnVisibility;
  }, [columnVisibility]);

  // Read by the URL writer in its effect, after the commit the change landed in. Every
  // server-facing handler below marks its change as the user's; `applySnapshot` marks its own.
  const lastChangeSource = useRef<ChangeSource>('user');

  // --- Handlers: resolve next state from ref, then setState + notify parent in event-handler context ---

  const handlePaginationChange = useCallback(
    (updater: PaginationState | ((prev: PaginationState) => PaginationState)) => {
      lastChangeSource.current = 'user';
      const next = typeof updater === 'function' ? updater(paginationRef.current) : updater;
      // A new object with the old numbers would still read as a change downstream and
      // report the same state a second time.
      if (next.pageIndex === paginationRef.current.pageIndex && next.pageSize === paginationRef.current.pageSize) {
        return;
      }
      paginationRef.current = next;
      setInternalPaginationRaw(next);
    },
    [],
  );

  // Reset to the first page. Called from the filter handlers so the page reset and
  // the filter change land in the SAME commit — the consolidated emit effect then
  // fires once with {newFilter, pageIndex: 0} instead of an intermediate emit
  // carrying the stale (pre-reset) page (which would trigger a redundant fetch).
  // Always commits a FRESH pagination object (even when already on page 0): the
  // table re-derives its filtered/paginated row model from the pagination state
  // reference, so without this the just-cleared filter can leave stale rows on screen.
  const resetToFirstPage = useCallback(() => {
    const next = {...paginationRef.current, pageIndex: 0};
    paginationRef.current = next;
    setInternalPaginationRaw(next);
  }, []);

  const handleSortingChange = useCallback((updater: SortingState | ((prev: SortingState) => SortingState)) => {
    lastChangeSource.current = 'user';
    const next = typeof updater === 'function' ? updater(sortingRef.current) : updater;
    sortingRef.current = next;
    setSortingInternal(next);
  }, []);

  const handleFiltersChange = useCallback(
    (updater: ColumnFiltersState | ((prev: ColumnFiltersState) => ColumnFiltersState)) => {
      lastChangeSource.current = 'user';
      const next = typeof updater === 'function' ? updater(columnFiltersRef.current) : updater;
      columnFiltersRef.current = next;
      setColumnFiltersInternal(next);
      resetToFirstPage();
    },
    [resetToFirstPage],
  );

  const handleGlobalFilterChange = useCallback(
    (value: string) => {
      lastChangeSource.current = 'user';
      setGlobalFilterInternal(value);
      resetToFirstPage();
    },
    [resetToFirstPage],
  );

  const handleColumnOrderChange = useCallback(
    (updater: ColumnOrderState | ((prev: ColumnOrderState) => ColumnOrderState)) => {
      const next = typeof updater === 'function' ? updater(columnOrderRef.current) : updater;
      columnOrderRef.current = next;
      setColumnOrderInternal(next);
      onColumnOrderChange?.(next);
    },
    [onColumnOrderChange],
  );

  const handleRowSelectionChange = useCallback(
    (updater: RowSelectionState | ((prev: RowSelectionState) => RowSelectionState)) => {
      const next = typeof updater === 'function' ? updater(rowSelectionRef.current) : updater;
      rowSelectionRef.current = next;
      setRowSelectionInternal(next);
      onRowSelectionChange?.(next);
    },
    [onRowSelectionChange],
  );

  const handleColumnVisibilityChange = useCallback(
    (updater: ColumnVisibilityState | ((prev: ColumnVisibilityState) => ColumnVisibilityState)) => {
      const next = typeof updater === 'function' ? updater(columnVisibilityRef.current) : updater;
      columnVisibilityRef.current = next;
      setColumnVisibilityInternal(next);
      onColumnVisibilityChange?.(next);
    },
    [onColumnVisibilityChange],
  );

  const handleExpandedChange = useCallback((updater: ExpandedState | ((prev: ExpandedState) => ExpandedState)) => {
    setExpanded((prev) => (typeof updater === 'function' ? updater(prev) : updater));
  }, []);

  const handleColumnSizingChange = useCallback(
    (updaterOrValue: ColumnSizingState | ((prev: ColumnSizingState) => ColumnSizingState)) => {
      setColumnSizing((prev) => (typeof updaterOrValue === 'function' ? updaterOrValue(prev) : updaterOrValue));
    },
    [],
  );

  // --- Sync persisted column layout to parent callbacks on mount ---
  // Pagination/sorting/filters/globalFilter are surfaced to the parent via the
  // consolidated onServerStateChange emit below (the DataTable owns that state);
  // only column order/visibility still notify the parent through dedicated callbacks.
  const hasSyncedPersistedState = useRef(false);

  useEffect(() => {
    // A view's layout is the one showing, so it is the one reported.
    const layout = initialView ?? persistedState;
    if (!isPersistenceEnabled || !layout) return;
    if (hasSyncedPersistedState.current) return;
    hasSyncedPersistedState.current = true;

    syncPersistedColumnLayout(layout, columnVisibility, onColumnOrderChange, onColumnVisibilityChange);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // --- Consolidated server-state emit ("DataTable owns the state" model) ---
  // For parents that opt in via onServerStateChange, emit the full server-facing
  // state on mount (resolved from persisted ?? defaults) and on every change.
  // This lets the parent gate its query until the first emit, firing exactly one
  // request at the correct (persisted) page size instead of a redundant request
  // at the default size followed by a second at the persisted size.
  //
  // Notifying a parent from an effect is safe (runs in the commit phase, not
  // during render) — the same pattern the mount-sync effect above relies on.
  // Filter changes reset the page within the same event-handler commit (see
  // handleFiltersChange/handleGlobalFilterChange), so this fires exactly once per
  // settled state — never an intermediate emit with a stale page index.
  //
  // The callback is read through a ref, so its identity is not a reason to emit. A
  // handler written inline is a new function on every render of the page, and one that
  // stores what it is given re-renders the page: with the callback in the dependency
  // list that is an emit per render, and a loop.
  const onServerStateChangeRef = useRef(onServerStateChange);
  useEffect(() => {
    onServerStateChangeRef.current = onServerStateChange;
  });
  const reportsServerState = Boolean(onServerStateChange);

  useEffect(() => {
    if (!reportsServerState) return;
    onServerStateChangeRef.current?.({
      pagination: internalPagination,
      sorting,
      columnFilters,
      globalFilter,
    });
  }, [reportsServerState, internalPagination, sorting, columnFilters, globalFilter]);

  // --- Report the table's own page changes to a host that holds the page ---
  // A change `pageIndex` made is not reported back: it is already the host's.
  const onPageIndexChangeRef = useRef(onPageIndexChange);
  useEffect(() => {
    onPageIndexChangeRef.current = onPageIndexChange;
  });
  const reportedPageIndex = useRef(internalPagination.pageIndex);
  useEffect(() => {
    if (internalPagination.pageIndex === reportedPageIndex.current) return;
    reportedPageIndex.current = internalPagination.pageIndex;
    if (internalPagination.pageIndex === hostPageIndex) return;
    onPageIndexChangeRef.current?.(internalPagination.pageIndex);
  }, [internalPagination.pageIndex, hostPageIndex]);

  // --- Persistence effect (P1 fix: separate mount guard) ---
  // Nothing is written on mount, unless the stored entry is in an earlier shape and is
  // being migrated. The column layout is written as preferences: only what differs from
  // the defaults captured on mount.
  useEffect(() => {
    if (!hasMounted.current) {
      hasMounted.current = true;
      if (!migratesStoredState) return;
    }
    if (!isPersistenceEnabled) return;

    persistWholeState({
      version: PERSISTED_STATE_VERSION,
      sorting,
      columnFilters,
      globalFilter,
      ...toColumnPreferences(
        {columnOrder, columnPinning, columnVisibility},
        {
          columnOrder: defaultColumnOrderRef.current,
          columnPinning: defaultColumnPinningRef.current,
          columnVisibility: defaultColumnVisibilityRef.current,
        },
      ),
      columnSizing,
      density,
      pageSize: internalPagination.pageSize,
      pageIndex: internalPagination.pageIndex,
      grouping,
      wrapCells,
    });
  }, [
    isPersistenceEnabled,
    migratesStoredState,
    persistWholeState,
    sorting,
    columnFilters,
    globalFilter,
    columnOrder,
    columnPinning,
    columnSizing,
    columnVisibility,
    density,
    internalPagination.pageSize,
    internalPagination.pageIndex,
    grouping,
    wrapCells,
  ]);

  // --- Clear selection on page change for server-side (P2 fix) ---
  // Adjust state during render when the page identity changes (same pattern as
  // `useIdentityVersion`). Bump `selectionClearEpoch` so the parent is notified after
  // paint without writing a ref during render.
  const [prevPageIndex, setPrevPageIndex] = useState(pagination.pageIndex);
  const [selectionClearEpoch, setSelectionClearEpoch] = useState(0);
  if (prevPageIndex !== pagination.pageIndex) {
    setPrevPageIndex(pagination.pageIndex);
    if (manualPagination && Object.keys(rowSelection).length > 0) {
      setRowSelectionInternal({});
      setSelectionClearEpoch((epoch) => epoch + 1);
    }
  }
  useEffect(() => {
    if (selectionClearEpoch === 0) return;
    onRowSelectionChange?.({});
    // Notify exactly once per page-change clear. The callback identity is not part of
    // the event; listing it would re-fire `{}` whenever the parent re-creates the handler.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectionClearEpoch]);

  // --- Reset to default ---
  // Uses refs captured on first mount so that reset always goes back to the true
  // defaults, even when the parent re-passes current state as initialFilters/etc.
  const handleResetToDefault = useCallback(() => {
    const defFilters = defaultFiltersRef.current;
    const defGlobalFilter = defaultGlobalFilterRef.current;
    const defSorting = defaultSortingRef.current;
    const defColumnOrder = defaultColumnOrderRef.current;
    const defColumnPinning = defaultColumnPinningRef.current;
    const defColumnVisibility = defaultColumnVisibilityRef.current;
    const defDensity = defaultDensityRef.current;
    const defPageSize = defaultPageSizeRef.current;
    const defRowSelection = defaultRowSelectionRef.current;
    const defGrouping = defaultGroupingRef.current;
    lastChangeSource.current = 'user';

    // Pagination/sorting/filters reset is surfaced to the parent via the
    // consolidated emit effect; column order/visibility/selection still notify
    // through their dedicated callbacks.
    setColumnFiltersInternal(defFilters);
    setGlobalFilterInternal(defGlobalFilter);

    setSortingInternal(defSorting);

    setColumnOrderInternal(defColumnOrder);
    onColumnOrderChange?.(defColumnOrder);

    setColumnSizing({});

    setColumnVisibilityInternal(defColumnVisibility);
    onColumnVisibilityChange?.(defColumnVisibility);

    setColumnPinning(defColumnPinning);

    setDensity(defDensity);
    setWrapCells(false);

    const resetPagination = {pageIndex: 0, pageSize: defPageSize};
    setInternalPaginationRaw(resetPagination);

    setRowSelectionInternal(defRowSelection);
    onRowSelectionChange?.(defRowSelection);

    setExpanded({});
    setGrouping([...defGrouping]);

    clearPersistedState();
  }, [onColumnOrderChange, onColumnVisibilityChange, onRowSelectionChange, clearPersistedState]);

  // --- Reset the column layout only ---
  // The Columns menu's "Reset columns". Order, visibility, widths and freezing go back to the
  // defaults captured on mount, so the persistence effect stores no column preferences.
  // Sorting, filters, density and the page stay as the user left them.
  const handleResetColumns = useCallback(() => {
    handleColumnOrderChange(defaultColumnOrderRef.current);
    handleColumnVisibilityChange(defaultColumnVisibilityRef.current);
    setColumnSizing({});
    setColumnPinning(defaultColumnPinningRef.current);
  }, [handleColumnOrderChange, handleColumnVisibilityChange]);

  // --- Take a whole state after mount ---
  // Back/forward and a saved-view switch. Every slice lands in one commit, so the emit
  // effect reports it once. The setters are called directly rather than through the
  // handlers: a filter here comes with its own page, which the handlers would reset.
  // Selection still clears on a page change in server mode, through the render-time check below.
  const applySnapshot = useCallback(
    (snapshot: TableSnapshot, {source}: {readonly source: Exclude<ChangeSource, 'user'>}) => {
      lastChangeSource.current = source;
      if (snapshot.pagination) {
        paginationRef.current = snapshot.pagination;
        setInternalPaginationRaw(snapshot.pagination);
      }
      if (snapshot.sorting) {
        sortingRef.current = snapshot.sorting;
        setSortingInternal(snapshot.sorting);
      }
      if (snapshot.columnFilters) {
        columnFiltersRef.current = snapshot.columnFilters;
        setColumnFiltersInternal(snapshot.columnFilters);
      }
      if (snapshot.globalFilter !== undefined) setGlobalFilterInternal(snapshot.globalFilter);
      if (snapshot.columnOrder) {
        columnOrderRef.current = snapshot.columnOrder;
        setColumnOrderInternal(snapshot.columnOrder);
        onColumnOrderChange?.(snapshot.columnOrder);
      }
      if (snapshot.columnVisibility) {
        columnVisibilityRef.current = snapshot.columnVisibility;
        setColumnVisibilityInternal(snapshot.columnVisibility);
        onColumnVisibilityChange?.(snapshot.columnVisibility);
      }
      if (snapshot.columnSizing) setColumnSizing(snapshot.columnSizing);
      if (snapshot.columnPinning) setColumnPinning(snapshot.columnPinning);
    },
    [onColumnOrderChange, onColumnVisibilityChange],
  );

  return {
    // State values
    density,
    setDensity,
    wrapCells,
    setWrapCells,
    sorting,
    columnFilters,
    globalFilter,
    columnOrder,
    columnPinning,
    columnSizing,
    columnVisibility,
    rowSelection,
    expanded,
    grouping,
    pagination,
    internalPagination,
    dataVersion,

    // Handlers
    handlePaginationChange,
    handleSortingChange,
    handleFiltersChange,
    handleGlobalFilterChange,
    handleColumnOrderChange,
    handleRowSelectionChange,
    handleColumnVisibilityChange,
    handleExpandedChange,
    handleColumnSizingChange,
    setColumnPinning,
    setGrouping,

    // Actions
    handleResetToDefault,
    handleResetColumns,
    applySnapshot,
    lastChangeSource,

    // Persistence
    isPersistenceEnabled,
    clearPersistedState,
  };
}
