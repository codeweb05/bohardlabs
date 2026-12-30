import {Box, LinearProgress, Paper, useMediaQuery, useTheme} from '@mui/material';
import {useEffect, useMemo, useRef} from 'react';

import {chromeColumn} from './chromeColumn';
import {DataTableConfigProvider} from './config/ConfigContext';
import {columnTotals} from './core/aggregate';
import {fitColumnSizing, measureContentWidths} from './core/measureColumns';
import {TableContainer} from './core/TableContainer';
import {DataTableProvider} from './DataTableContext';
import {DATE_API_FORMAT} from './filters/dateFormats';
import {defaultFilterFn} from './filters/filterFns';
import {resolveFillHeight, useFillHeight} from './hooks/useFillHeight';
import {useFullscreen} from './hooks/useFullscreen';
import {useIdentityVersion} from './hooks/useIdentityVersion';
import {DataTableLabelsProvider} from './i18n';
import {readInitialPinning} from './initialPinning';
import {readSortingFn} from './legacySortingFn';
import {CardView} from './mobile/CardView';
import {DataTablePagination} from './pagination/DataTablePagination';
import {RowDetailProvider} from './rowDetail/RowDetailContext';
import {RowDetailPanel} from './rowDetail/RowDetailPanel';
import {useTableRowDetail} from './rowDetail/useTableRowDetail';
import {EmptyState} from './states/EmptyState';
import {ErrorState} from './states/ErrorState';
import {LoadingState} from './states/LoadingState';
import {BulkActions} from './toolbar/BulkActions';
import {DataTableToolbar} from './toolbar/DataTableToolbar';
import {FilterChips} from './toolbar/FilterChips';
import type {DataTableColumnDef, DataTableProps, RowData} from './types';
import {DEFAULT_HEADER_CASE, DEFAULT_PAGE_SIZE, DEFAULT_PAGE_SIZE_OPTIONS} from './types';
import {useInitialUrl, useUrlState} from './url/useUrlState';
import {useDataTableState, type TableSnapshot} from './useDataTableState';
import {appliedSearch, useTableInstance} from './useTableInstance';
import {SavedViewsBar} from './views/SavedViewsBar';
import {useSavedViews, useViewPreferences} from './views/useSavedViews';
import {useViewSync} from './views/useViewSync';

/**
 * A server-driven data table: TanStack Table for the engine, MUI for the shell.
 *
 * It owns its own pagination, sorting, filter, search, column and density state, persists
 * that state per `tableId`, and reports the server-facing part as one object through
 * `onServerStateChange`. The consumer turns that into query params and hands back one page
 * of rows plus a total. Nothing about that state is passed in as controlled props, which is
 * what keeps a filter change from fetching twice.
 *
 * Client-side is the same component with the manual flags off, holding the whole dataset.
 *
 * ```tsx
 * // Client-side: hand it everything, it does the rest.
 * <DataTable columns={columns} data={orders} ariaLabel="Orders" />
 * ```
 *
 * ```tsx
 * // Server-side, the intended use.
 * const {serverState, onServerStateChange} = useTableServerState('orders');
 * const {data, isLoading, isFetching, isError, refetch} = useOrders(toParams(serverState));
 *
 * <DataTable
 *   tableId="orders"                       // same id as the hook: it is the persistence key
 *   columns={columns}
 *   data={data?.data ?? []}                // one page
 *   totalRows={data?.meta?.total ?? 0}     // the real size
 *   manualPagination
 *   manualSorting
 *   manualFiltering
 *   isLoading={isLoading}
 *   isFetching={isFetching}
 *   isError={isError}
 *   onRetry={refetch}
 *   onServerStateChange={onServerStateChange}
 *   ariaLabel="Orders"
 * />
 * ```
 *
 * Its parts (headers, cells, toolbar, pager) are deliberately not exported. Everything a
 * consumer influences is a prop, a column definition, or a theme token.
 *
 * @see {@link DataTableProps} for every option, grouped by feature.
 * @see {@link useTableServerState} for the state seeding that avoids a double fetch.
 */
export function DataTable<TData extends RowData>(props: Readonly<DataTableProps<TData>>) {
  const {
    // Data
    columns,
    data,
    totalRows,
    tableId,
    urlState,
    views = false,
    viewStore,
    getRowId,

    // Loading/Error states
    isLoading = false,
    isFetching = false,
    isError = false,
    error,
    onRetry,

    // Server-side mode
    manualPagination = false,
    manualSorting = false,
    manualFiltering = false,
    aggregates,

    // Pagination
    enablePagination = true,
    pageSize: initialPageSize = DEFAULT_PAGE_SIZE,
    pageSizeOptions = DEFAULT_PAGE_SIZE_OPTIONS,
    pageIndex,
    onPageIndexChange,
    onServerStateChange,

    // Sorting
    enableSorting = true,
    enableMultiSort = false,
    initialSorting = [],

    // Filtering
    enableFiltering = true,
    enableGlobalFilter = true,
    enableFilterChips = false,
    filterPanelCloseSide = 'start',
    globalFilterPlaceholder,
    globalFilterHelperText,
    initialFilters = [],
    initialGlobalFilter = '',

    // Column management
    enableColumnOrdering = true,
    enableColumnResizing = false,
    enableColumnPinning = true,
    enableColumnVisibility = true,
    initialColumnOrder = [],
    initialColumnPinning,
    initialColumnVisibility = {},
    onColumnOrderChange,
    onColumnVisibilityChange,

    // Row selection
    enableRowSelection = false,
    enableMultiRowSelection = true,
    initialRowSelection = {},
    onRowSelectionChange,
    onSelectionChange,

    // Row actions
    rowActions,
    bulkActions,
    bulkActionsPosition,
    onBulkActionResult,

    // Inline editing
    onRowEdit,

    // Expanding
    enableExpanding = false,
    renderExpandedRow,
    expandTrigger = 'icon',
    animateExpansion = true,

    // Grouping
    enableGrouping = false,
    initialGrouping = [],

    // Export
    enableExport = false,
    exportFormats = ['csv'],
    exportFileName = 'export',
    enableCsvFormulaGuard = true,
    onExport,
    onExportStart,
    onExportComplete,
    exportRows,
    exportRowLimit,

    // UI
    density: initialDensity = 'comfortable',
    enableDensityToggle = false,
    enableDisplayMenu = false,
    stickyHeader = false,
    maxHeight,
    fillHeight,
    emptyMessage,
    showToolbar = true,
    toolbarContent,
    showPagination = true,
    containerSx,
    labels,
    slots,
    dateFormats,
    cellOverflow = 'ellipsis',
    headerCase = DEFAULT_HEADER_CASE,
    getRowSx,

    // Mobile
    mobileBreakpoint = 'sm',
    enableMobileCardView = true,
    renderMobileCard,
    cardTapAction,

    // Row detail
    renderRowDetail,
    rowDetailPosition = 'right',
    rowDetailTitle,
    rowDetailId,
    rowDetailRow,
    onRowDetailChange,

    // Events
    onRowClick,
    onRowDoubleClick,
    // Accessibility
    ariaLabel,
  } = props;

  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down(mobileBreakpoint));

  // The URL is read once, before the state is seeded, so the first render already shows it.
  const urlOptions = {columns, defaults: {sorting: initialSorting, pageSize: initialPageSize}};
  const initialUrl = useInitialUrl(urlState, urlOptions);

  // The column layout the props declare, which views and the stored entry are measured against.
  const defaultLayout = {
    columnOrder: initialColumnOrder,
    columnPinning: readInitialPinning(initialColumnPinning),
    // A column declared `hidden` starts hidden; `initialColumnVisibility` has the last word.
    columnVisibility: {
      ...Object.fromEntries(
        columns.filter((column) => column.hidden && column.enableHiding !== false).map((column) => [column.id, false]),
      ),
      ...initialColumnVisibility,
    },
  };
  const viewOptions = {columns, defaults: {sorting: initialSorting, pageSize: initialPageSize, layout: defaultLayout}};

  // Saved views resolve the tab in front before the state is seeded, so the first query is its own.
  // The table's state is only there after the views, so a view reaches it through this ref.
  const applyView = useRef<((snapshot: Required<TableSnapshot>) => void) | null>(null);
  const preferences = useViewPreferences(views, tableId, {
    columnFilters: initialFilters,
    globalFilter: initialGlobalFilter,
  });
  const savedViews = useSavedViews({
    enabled: views,
    tableId,
    viewStore,
    options: viewOptions,
    initialUrl,
    preferences,
    apply: (snapshot) => applyView.current?.(snapshot),
  });

  // All state management extracted to hook
  const state = useDataTableState({
    tableId,
    initialUrl,
    initialView: savedViews?.initial,
    initialPageSize,
    pageIndex,
    onPageIndexChange,
    onServerStateChange,
    initialSorting,
    initialFilters,
    initialGlobalFilter,
    initialColumnOrder: defaultLayout.columnOrder,
    initialColumnPinning: defaultLayout.columnPinning,
    initialColumnVisibility: defaultLayout.columnVisibility,
    columnIds: columns.map((column) => column.id),
    onColumnOrderChange,
    onColumnVisibilityChange,
    initialRowSelection,
    onRowSelectionChange,
    manualPagination,
    initialDensity,
    initialGrouping,
    data,
  });
  useUrlState({urlState, options: urlOptions, initialUrl, table: state});

  // The live state flows into the tab in front, and a view brought to the front into the table.
  useViewSync(savedViews, state, viewOptions, applyView);

  const valueFormat = dateFormats?.value ?? DATE_API_FORMAT;

  // Build columns with selection column if enabled
  const tableColumns = useMemo(() => {
    const cols: DataTableColumnDef<TData>[] = [];

    if (enableExpanding) {
      cols.push(chromeColumn<TData>('expand', 48));
    }

    if (enableRowSelection) {
      cols.push(chromeColumn<TData>('select', 48));
    }

    const columnsWithDefaults = columns.map((column) => {
      const col = readSortingFn(column);
      // Only where the column brought none of its own. Spread in rather than assigned,
      // because an explicit `filterFn: undefined` switches TanStack's automatic choice off.
      const filterFn = col.filterFn ?? defaultFilterFn<TData>(col, valueFormat);
      return {
        ...col,
        ...(filterFn && {filterFn}),
        size: col.size ?? 150,
        minSize: col.minSize ?? 50,
        maxSize: col.maxSize ?? 500,
        enableResizing: col.enableResizing !== false,
        enableHiding: col.enableHiding !== false,
      };
    });
    cols.push(...columnsWithDefaults);

    if (rowActions && rowActions.length > 0) {
      cols.push(chromeColumn<TData>('actions', 56, ''));
    }

    return cols;
  }, [columns, enableExpanding, enableRowSelection, rowActions, valueFormat]);

  // A counter over `tableColumns` identity, mirroring `dataVersion` in useDataTableState.
  // Headers and cell renderers both come off the column definitions and are read through
  // the stable `table` reference, which gives the React Compiler nothing that changes when
  // an app swaps its columns (translating them, or showing a different set on the same
  // page). Without this, the old headers stay on screen over the new data.
  const columnsVersion = useIdentityVersion(tableColumns);

  const table = useTableInstance({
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
  });

  // What the toolbar and the chips call active has to be what the rows were filtered by.
  const search = appliedSearch(state.globalFilter, enableGlobalFilter, manualFiltering);

  const contentRef = useRef<HTMLDivElement>(null);
  const rowDetail = useTableRowDetail({
    enabled: renderRowDetail !== undefined,
    table,
    pagination: state.pagination,
    manualPagination,
    totalRows,
    loading: isLoading || isFetching,
    error: isError,
    // A tab switch closes the panel too, even onto a view with the same filters.
    queryKey: JSON.stringify([state.sorting, state.columnFilters, state.globalFilter, savedViews?.record.activeId]),
    container: contentRef,
    controlledId: rowDetailId,
    fallbackRow: rowDetailRow,
    onChange: onRowDetailChange,
  });

  // Compute selected rows lazily — only when bulk actions or onSelectionChange exist
  const needsSelectedRows = (bulkActions && bulkActions.length > 0) || !!onSelectionChange;
  const selectedRows = useMemo(() => {
    if (!needsSelectedRows) return [];
    return table.getFilteredSelectedRowModel().rows.map((row) => row.original);
    // `table` is a new object whenever its options or state change, the selection included.
  }, [table, needsSelectedRows]);

  // Which rows were selected the last time the consumer was told. Compared by id, not by
  // count: swapping one row for another is a change, and a new `onSelectionChange`
  // identity on its own is not.
  const reportedSelectionRef = useRef(JSON.stringify([]));

  // Notify about selection changes
  useEffect(() => {
    if (!onSelectionChange) return;
    // Serialize the array rather than joining with a delimiter: row ids are arbitrary
    // strings, so an empty id or one containing the delimiter must remain distinct.
    const selection = JSON.stringify(Object.keys(state.rowSelection).sort());
    if (selection !== reportedSelectionRef.current) {
      reportedSelectionRef.current = selection;
      onSelectionChange(selectedRows);
    }
  }, [state.rowSelection, selectedRows, onSelectionChange]);

  // Handle filters reset from toolbar
  const handleFiltersReset = () => {
    state.handleFiltersChange([]);
    state.handleGlobalFilterChange('');
  };

  // The Display menu. Fullscreen covers the page with the Paper; fitting measures the
  // rendered table, which is absent while loading, empty or in an error state.
  const paperRef = useRef<HTMLDivElement>(null);
  const fullscreen = useFullscreen();
  const fill = useFillHeight({
    options: resolveFillHeight(fillHeight),
    paperRef,
    isFullscreen: fullscreen.isFullscreen,
  });
  const handleFitColumns = () => {
    const tableEl = paperRef.current?.querySelector('table');
    if (!tableEl) return;
    const fitted = fitColumnSizing(table.getVisibleLeafColumns(), measureContentWidths(tableEl));
    state.handleColumnSizingChange((sizing) => ({...sizing, ...fitted}));
  };

  // Footer totals. A server table holds one page, so it shows what the API computed and
  // never works a total out itself. A client table totals the rows its filters keep; the
  // filter state and the data are what tell this memo the filtered rows moved.
  const isServerMode = manualPagination || manualFiltering;
  const totals = useMemo(
    () => (isServerMode ? aggregates : columnTotals(table)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isServerMode, aggregates, table, state.columnFilters, state.globalFilter, state.dataVersion, columnsVersion], // oxlint-disable-line react/memo-dependencies
  );

  // Determine what to render
  const showMobileView = isMobile && enableMobileCardView;
  const hasData = data.length > 0;
  // A server page can come back empty while the table is not: the last row of the last
  // page was deleted, or a stored page index points past the end. The pager is then the
  // only way back.
  const hasOtherPages = manualPagination && (state.pagination.pageIndex > 0 || (totalRows ?? 0) > 0);
  const hasSelection = Object.keys(state.rowSelection).length > 0;
  const showBulkActions = bulkActions && bulkActions.length > 0 && hasSelection && selectedRows.length > 0;

  // Compute visible column count for loading state (fix 3.1)
  const visibleColumnCount = useMemo(() => {
    let count = 0;
    for (const col of tableColumns) {
      const colId = col.id;
      if (colId && state.columnVisibility[colId] === false) continue;
      count++;
    }
    return count;
  }, [tableColumns, state.columnVisibility]);

  return (
    <DataTableLabelsProvider labels={labels}>
      <DataTableConfigProvider slots={slots} dateFormats={dateFormats}>
        <DataTableProvider
          table={table}
          density={state.density}
          setDensity={state.setDensity}
          isMobile={isMobile}
          onRowEdit={onRowEdit}
          rowSelection={state.rowSelection}
          pagination={state.pagination}
          columnSizing={state.columnSizing}
          columnVisibility={state.columnVisibility}
          columnOrder={state.columnOrder}
          columnPinning={state.columnPinning}
          sorting={state.sorting}
          expanded={state.expanded}
          dataVersion={state.dataVersion}
          columnsVersion={columnsVersion}
        >
          <RowDetailProvider value={rowDetail.link}>
            <Paper
              ref={paperRef}
              elevation={0}
              sx={{
                width: '100%',
                overflow: 'hidden',
                border: `1px solid ${theme.palette.divider}`,
                borderRadius: 2,
                bgcolor: 'background.paper',
                ...containerSx,
                // Over the host's whole chrome and under the table's own menus, drawers and dialogs: one
                // below the modal layer. A permanent nav drawer sits at `zIndex.drawer` (1200) and an
                // app bar on MUI's clipped-drawer recipe at `zIndex.drawer + 1`; at `zIndex.appBar + 1`
                // the table sat under both, which covered its left columns and its toolbar.
                ...(fullscreen.isFullscreen && {
                  position: 'fixed',
                  inset: 0,
                  zIndex: theme.zIndex.modal - 1,
                  overflow: 'auto',
                  border: 'none',
                  borderRadius: 0,
                }),
              }}
            >
              <SavedViewsBar views={savedViews} />

              {/* Toolbar */}
              {showToolbar && (
                <DataTableToolbar
                  table={table}
                  columns={tableColumns}
                  enableGlobalFilter={enableGlobalFilter}
                  globalFilterPlaceholder={globalFilterPlaceholder}
                  globalFilterHelperText={globalFilterHelperText}
                  globalFilter={search}
                  onGlobalFilterChange={state.handleGlobalFilterChange}
                  enableColumnOrdering={enableColumnOrdering}
                  enableColumnPinning={enableColumnPinning}
                  enableDensityToggle={enableDensityToggle}
                  density={state.density}
                  onDensityChange={state.setDensity}
                  enableDisplayMenu={enableDisplayMenu}
                  wrapCells={state.wrapCells}
                  onWrapCellsChange={state.setWrapCells}
                  isFullscreen={fullscreen.isFullscreen}
                  onFullscreenToggle={fullscreen.toggle}
                  onFitColumns={enableColumnResizing && !showMobileView ? handleFitColumns : undefined}
                  enableFiltering={enableFiltering}
                  columnFilters={state.columnFilters}
                  onFiltersReset={handleFiltersReset}
                  filterPanelCloseSide={filterPanelCloseSide}
                  onResetToDefault={state.handleResetToDefault}
                  onResetColumns={state.handleResetColumns}
                  enableColumnVisibility={enableColumnVisibility}
                  enableExport={enableExport}
                  exportFormats={exportFormats}
                  exportFileName={exportFileName}
                  enableCsvFormulaGuard={enableCsvFormulaGuard}
                  onExport={onExport}
                  onExportStart={onExportStart}
                  onExportComplete={onExportComplete}
                  exportRows={exportRows}
                  exportRowLimit={exportRowLimit}
                  totalRows={totalRows}
                  manualPagination={manualPagination}
                  isMobile={isMobile}
                  bulkActions={bulkActions}
                  selectedRows={selectedRows}
                  onBulkActionResult={onBulkActionResult}
                  toolbarContent={toolbarContent}
                />
              )}

              {/* What is narrowing the list. Every clear goes through the state handlers, which
                  reset the page. */}
              {enableFilterChips && (
                <FilterChips
                  columns={columns}
                  columnFilters={state.columnFilters}
                  globalFilter={search}
                  onRemove={(id) =>
                    state.handleFiltersChange((filters) => filters.filter((filter) => filter.id !== id))
                  }
                  onClearAll={handleFiltersReset}
                />
              )}

              {/* Bulk Actions Bar (desktop only; the sticky one floats over the page) */}
              {showBulkActions && !isMobile && (
                <BulkActions
                  table={table}
                  actions={bulkActions}
                  rowSelection={state.rowSelection}
                  onResult={onBulkActionResult}
                  position={bulkActionsPosition}
                  matchingCount={manualPagination ? totalRows : undefined}
                />
              )}

              {/* Main Content */}
              <Box ref={contentRef} sx={{position: 'relative'}} data-testid="data-table-content">
                {/* Background fetch indicator */}
                {isFetching && !isLoading && (
                  <LinearProgress
                    sx={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      right: 0,
                      height: 2,
                      zIndex: 1,
                    }}
                  />
                )}

                {/* Loading State — render skeleton rows at the resolved page size so the scroll
                  container keeps full height during the load. Without this, server-side tables
                  collapse to a short skeleton on the first render after a back-navigation, and
                  the router restores scroll against the short container (jumping toward the top)
                  before the real rows render a tick later. */}
                {isLoading && (
                  <LoadingState columns={visibleColumnCount} rows={state.pagination.pageSize} density={state.density} />
                )}

                {/* Error State */}
                {!isLoading && isError && <ErrorState error={error} onRetry={onRetry} />}

                {/* Empty State */}
                {!isLoading && !isError && !hasData && <EmptyState message={emptyMessage} />}

                {/* Data Display */}
                {!isLoading && !isError && hasData && (
                  <>
                    {showMobileView ? (
                      <CardView
                        table={table}
                        rowActions={rowActions}
                        renderCard={renderMobileCard}
                        onRowClick={onRowClick}
                        cardTapAction={cardTapAction ?? (onRowClick || renderRowDetail ? 'open' : 'select')}
                        enableSorting={enableSorting}
                        enableExpanding={enableExpanding}
                        renderExpandedRow={renderExpandedRow}
                        animateExpansion={animateExpansion}
                        ariaLabel={ariaLabel}
                      />
                    ) : (
                      <TableContainer
                        table={table}
                        stickyHeader={stickyHeader}
                        maxHeight={fill.height ?? maxHeight}
                        scrollRef={fill.scrollRef}
                        enableColumnResizing={enableColumnResizing}
                        enableColumnPinning={enableColumnPinning}
                        columnSizing={state.columnSizing}
                        rowActions={rowActions}
                        onRowClick={onRowClick}
                        onRowDoubleClick={onRowDoubleClick}
                        defaultOverflow={state.wrapCells ? 'wrap' : cellOverflow}
                        headerCase={headerCase}
                        enableExpanding={enableExpanding}
                        expandTrigger={expandTrigger}
                        renderExpandedRow={renderExpandedRow}
                        animateExpansion={animateExpansion}
                        getRowSx={getRowSx}
                        ariaLabel={ariaLabel}
                        totals={totals}
                      />
                    )}
                  </>
                )}
              </Box>

              {/* Pagination */}
              {showPagination && enablePagination && (hasData || hasOtherPages) && !isLoading && !isError && (
                <DataTablePagination table={table} totalRows={totalRows} pageSizeOptions={pageSizeOptions} />
              )}
            </Paper>
          </RowDetailProvider>
          {renderRowDetail && (
            <RowDetailPanel
              table={table}
              detail={rowDetail.detail}
              position={rowDetailPosition}
              fullScreen={isMobile}
              renderRowDetail={renderRowDetail}
              renderTitle={rowDetailTitle}
              onExited={rowDetail.onExited}
            />
          )}
        </DataTableProvider>
      </DataTableConfigProvider>
    </DataTableLabelsProvider>
  );
}
