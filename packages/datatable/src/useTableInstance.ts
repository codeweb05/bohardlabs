import type {
  ColumnFiltersState,
  ExpandedState,
  PaginationState,
  Row,
  RowSelectionState,
  SortingState,
  ColumnVisibilityState,
  Table,
  TableOptions,
} from '@tanstack/react-table';
import {useTable} from '@tanstack/react-table';
import {useEffect, useMemo} from 'react';

import {dataTableFeatures} from './core/features';
import type {DataTableFeatures} from './core/features';
import {resolveColumnOrder, resolveColumnPinning} from './hooks/useColumnPinning';
import type {DataTableColumnDef, RowData} from './types';
import type {useDataTableState} from './useDataTableState';

type DataTableState = ReturnType<typeof useDataTableState>;

/** What the table filters by when column filters are off: stored ones stay unapplied. */
const NO_FILTERS: ColumnFiltersState = [];

/**
 * The search the rows on screen reflect. With the search box off a stored one stays
 * unapplied, except where a server filters: its rows already have the search in them, and
 * an export asks it for the same rows.
 */
export function appliedSearch(search: string, enableGlobalFilter: boolean, manualFiltering: boolean): string {
  return enableGlobalFilter || manualFiltering ? search : '';
}

export interface UseTableInstanceOptions<TData extends RowData> {
  readonly data: readonly TData[];
  readonly tableColumns: readonly DataTableColumnDef<TData>[];
  readonly totalRows?: number;
  readonly getRowId?: (row: TData) => string;
  readonly state: DataTableState;

  readonly enablePagination: boolean;
  readonly manualPagination: boolean;

  readonly enableSorting: boolean;
  readonly manualSorting: boolean;
  readonly enableMultiSort: boolean;

  readonly enableFiltering: boolean;
  readonly enableGlobalFilter: boolean;
  readonly manualFiltering: boolean;

  readonly enableColumnPinning: boolean;
  readonly enableColumnResizing: boolean;

  readonly enableRowSelection: boolean | ((row: Row<DataTableFeatures, TData>) => boolean);
  readonly enableMultiRowSelection: boolean;

  readonly enableExpanding: boolean;
  readonly enableGrouping: boolean;
}

export function useTableInstance<TData extends RowData>(options: UseTableInstanceOptions<TData>) {
  const {
    data,
    tableColumns,
    totalRows,
    getRowId,
    state,
    enablePagination,
    manualPagination,
    enableSorting,
    manualSorting,
    enableMultiSort,
    enableFiltering,
    enableGlobalFilter,
    manualFiltering,
    enableColumnPinning,
    enableColumnResizing,
    enableRowSelection,
    enableMultiRowSelection,
    enableExpanding,
    enableGrouping,
  } = options;

  // The search box is a filter too, and it stays on screen when column filters are off.
  const filters = enableFiltering || enableGlobalFilter;
  // Every row model is registered in `dataTableFeatures`, so a model this table does not use
  // is switched off with its `manual*` flag rather than by leaving it out.
  const pagesItsOwnRows = enablePagination && !manualPagination;

  const allColumnIds = useMemo(
    () => tableColumns.map((column) => column.id).filter((id): id is string => Boolean(id)),
    [tableColumns],
  );

  // Normalize the stored order and pinned block against the columns the table actually
  // has. Doing it here rather than only at write time also repairs state persisted by an
  // earlier build, which could otherwise strand the selection checkbox mid-row.
  const columnOrder = useMemo(
    () => resolveColumnOrder(state.columnOrder, allColumnIds, state.columnPinning.start),
    [state.columnOrder, state.columnPinning.start, allColumnIds],
  );

  // Derived from the resolved order, never from the order the pins were added in: the
  // header renders the pinned array as-is while the body renders `columnOrder`.
  const columnPinning = useMemo(
    () => resolveColumnPinning(state.columnPinning, columnOrder),
    [state.columnPinning, columnOrder],
  );

  // `useTable` hands back a new table object whenever the options object it is given is new,
  // so an inline object here would make every render look like a state change to the
  // `[table]` effects and memos downstream. Keyed on what actually goes into it.
  const tableOptions = useMemo<TableOptions<DataTableFeatures, TData>>(
    () => ({
      features: dataTableFeatures,
      data,
      columns: tableColumns,
      state: {
        sorting: state.sorting,
        columnFilters: enableFiltering ? state.columnFilters : NO_FILTERS,
        globalFilter: appliedSearch(state.globalFilter, enableGlobalFilter, manualFiltering),
        pagination: state.pagination,
        columnOrder,
        columnPinning,
        columnSizing: state.columnSizing,
        columnVisibility: state.columnVisibility,
        rowSelection: state.rowSelection,
        expanded: state.expanded,
        grouping: state.grouping,
      },
      // TanStack defaults it to true, so a column would still sort from its header.
      enableSorting,
      manualPagination: !pagesItsOwnRows,
      manualSorting: !enableSorting || manualSorting,
      manualFiltering: !filters || manualFiltering,
      manualGrouping: !enableGrouping,
      getRowId: getRowId ? (row) => getRowId(row) : (row) => String(row.id),

      ...(enablePagination && {
        // TanStack would send the table to page one after every re-sort, re-filter and new
        // `data` array. A filter resets the page itself, a sort should not move it, and
        // rows that go away are handled below.
        autoResetPageIndex: false,
        // Zero is a known server total too. Leaving it as `undefined` tells TanStack the
        // page count is unknown (`-1`), which makes an empty result impossible to normalize.
        // `== null` because a consumer's API types may hand over a `null` total.
        pageCount: totalRows == null ? undefined : Math.ceil(totalRows / state.pagination.pageSize),
        onPaginationChange: state.handlePaginationChange as (
          updater: PaginationState | ((prev: PaginationState) => PaginationState),
        ) => void,
      }),

      ...(enableSorting && {
        enableMultiSort,
        enableSortingRemoval: true,
        onSortingChange: state.handleSortingChange as (
          updater: SortingState | ((prev: SortingState) => SortingState),
        ) => void,
      }),

      ...(filters && {
        onColumnFiltersChange: state.handleFiltersChange,
        onGlobalFilterChange: state.handleGlobalFilterChange,
        globalFilterFn: 'includesString',
      }),

      onColumnOrderChange: state.handleColumnOrderChange,

      enableColumnPinning,
      onColumnPinningChange: state.setColumnPinning,

      onColumnVisibilityChange: state.handleColumnVisibilityChange as (
        updater: ColumnVisibilityState | ((prev: ColumnVisibilityState) => ColumnVisibilityState),
      ) => void,

      enableColumnResizing,
      columnResizeMode: 'onChange',
      columnResizeDirection: 'ltr',
      onColumnSizingChange: state.handleColumnSizingChange,

      enableRowSelection,
      enableMultiRowSelection,
      onRowSelectionChange: state.handleRowSelectionChange as (
        updater: RowSelectionState | ((prev: RowSelectionState) => RowSelectionState),
      ) => void,

      onExpandedChange: state.handleExpandedChange as (
        updater: ExpandedState | ((prev: ExpandedState) => ExpandedState),
      ) => void,
      getRowCanExpand: enableExpanding ? () => true : () => false,

      ...(enableGrouping && {
        onGroupingChange: state.setGrouping,
      }),
    }),
    [
      data,
      tableColumns,
      totalRows,
      getRowId,
      state.sorting,
      state.columnFilters,
      state.globalFilter,
      state.pagination,
      state.columnSizing,
      state.columnVisibility,
      state.rowSelection,
      state.expanded,
      state.grouping,
      state.handlePaginationChange,
      state.handleSortingChange,
      state.handleFiltersChange,
      state.handleGlobalFilterChange,
      state.handleColumnOrderChange,
      state.setColumnPinning,
      state.handleColumnVisibilityChange,
      state.handleColumnSizingChange,
      state.handleRowSelectionChange,
      state.handleExpandedChange,
      state.setGrouping,
      columnOrder,
      columnPinning,
      enableSorting,
      manualSorting,
      enableMultiSort,
      enableFiltering,
      enableGlobalFilter,
      filters,
      manualFiltering,
      pagesItsOwnRows,
      enablePagination,
      enableColumnPinning,
      enableColumnResizing,
      enableRowSelection,
      enableMultiRowSelection,
      enableExpanding,
      enableGrouping,
    ],
  );

  const table = useTable(tableOptions);

  useLastPageWithRows(table, state.pagination.pageIndex, pagesItsOwnRows);

  return table;
}

/**
 * When the table does the paging and the rows under the current page go away (a delete, a
 * refetch that returns fewer), show the last page that still has rows instead of an empty
 * one. A server-driven table is not handled here: its pager moves it back once the server
 * reports a total the page is beyond.
 */
function useLastPageWithRows<TData extends RowData>(
  table: Table<DataTableFeatures, TData>,
  pageIndex: number,
  pagesItsOwnRows: boolean,
) {
  'use no memo';
  const lastPage = pagesItsOwnRows ? Math.max(table.getPageCount() - 1, 0) : pageIndex;
  useEffect(() => {
    if (pageIndex > lastPage) table.setPageIndex(lastPage);
  }, [table, pageIndex, lastPage]);
}
