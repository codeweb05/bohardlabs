import {TableContainer as MuiTableContainer, Table} from '@mui/material';
import type {ColumnSizingState, Table as TanstackTable} from '@tanstack/react-table';
import {useMemo, useRef} from 'react';

import {useTableUI} from '../DataTableContext.hooks';
import {type TableExpansionProps} from '../expansion';
import {PINNED_SEPARATOR, resolveStickyColumnIds, useStickyColumnOffsets} from '../hooks/useColumnPinning';
import type {CellOverflowMode, HeaderCase, RowAction, RowData} from '../types';
import {DENSITY_CONFIG} from '../types';
import type {DataTableFeatures} from './features';
import {TableBody} from './TableBody';
import {TableFooter} from './TableFooter';
import {TableHeader} from './TableHeader';

interface TableContainerProps<TData extends RowData> extends TableExpansionProps<TData> {
  readonly table: TanstackTable<DataTableFeatures, TData>;
  readonly stickyHeader?: boolean;
  readonly maxHeight?: number | string;
  /** The scroll box, for `fillHeight` to measure. */
  readonly scrollRef?: React.Ref<HTMLDivElement>;
  readonly enableColumnResizing?: boolean;
  readonly enableColumnPinning?: boolean;
  readonly columnSizing?: ColumnSizingState;
  readonly rowActions?: readonly RowAction<TData>[];
  readonly onRowClick?: (row: TData) => void;
  readonly onRowDoubleClick?: (row: TData) => void;
  readonly defaultOverflow?: CellOverflowMode;
  readonly headerCase?: HeaderCase;
  /** Accessible name for the table. Belongs here: `<table>` has an implicit `table` role. */
  readonly ariaLabel?: string;
  /** Footer totals by column id; no footer row without one to show. */
  readonly totals?: Readonly<Record<string, number | null>>;
}

export function TableContainerComponent<TData extends RowData>({
  table,
  stickyHeader = false,
  maxHeight,
  scrollRef,
  enableColumnResizing = false,
  enableColumnPinning = false,
  columnSizing,
  rowActions,
  onRowClick,
  onRowDoubleClick,
  defaultOverflow = 'ellipsis',
  headerCase,
  enableExpanding = false,
  expandTrigger = 'icon',
  renderExpandedRow,
  animateExpansion = true,
  getRowSx,
  ariaLabel,
  totals,
}: Readonly<TableContainerProps<TData>>) {
  // P0 fix (1.1): Use granular hook instead of merged context
  const {density, columnPinning, columnVisibility} = useTableUI();
  const densityConfig = DENSITY_CONFIG[density];

  // Total table width when column resizing is enabled: the columns on screen, each at the
  // width it is styled with below. Summed from the sizing and visibility state rather than
  // asked of `table.getTotalSize()`, which reads through the stable `table`: the React
  // Compiler caches its first answer, and the table stays the width it was while the
  // columns inside it are resized or hidden. Pinned columns count, as they do there.
  const totalWidth = useMemo(() => {
    if (!enableColumnResizing) return undefined;
    return table
      .getAllLeafColumns()
      .filter((column) => columnVisibility?.[column.id] !== false)
      .reduce((total, column) => total + (columnSizing?.[column.id] ?? column.getSize()), 0);
  }, [enableColumnResizing, table, columnSizing, columnVisibility]);

  // Frozen columns, serialized in visual order. A string rather than an array so it
  // compares by value and the React Compiler re-renders the header and rows on a change.
  const tableRef = useRef<HTMLTableElement>(null);
  const pinnedLeft = enableColumnPinning ? (columnPinning?.start ?? []) : [];
  const pinnedColumns = resolveStickyColumnIds(table, pinnedLeft, columnVisibility).join(PINNED_SEPARATOR);
  useStickyColumnOffsets(tableRef, pinnedColumns);

  // Generate CSS for column widths that updates on every resize
  // This creates a style element that efficiently updates column widths
  const columnStyles = useMemo(() => {
    if (!enableColumnResizing || !columnSizing) return {};

    // Build styles for each column based on current sizing
    const styles: Record<string, React.CSSProperties> = {};
    table.getAllColumns().forEach((column) => {
      const width = columnSizing[column.id] ?? column.getSize();
      styles[column.id] = {width, minWidth: width, maxWidth: width};
    });
    return styles;
  }, [enableColumnResizing, columnSizing, table]);

  return (
    <MuiTableContainer
      ref={scrollRef}
      sx={{
        width: '100%',
        maxHeight: maxHeight ?? (stickyHeader ? 'calc(100vh - 330px)' : undefined),
        overflow: 'auto',
        position: 'relative',
        '& .MuiTableCell-root': {
          padding: densityConfig.cellPadding,
          fontSize: densityConfig.fontSize,
        },
      }}
    >
      <Table
        ref={tableRef}
        aria-label={ariaLabel}
        stickyHeader={stickyHeader}
        size={density === 'compact' ? 'small' : 'medium'}
        sx={{
          minWidth: '100%',
          width: totalWidth ? `${totalWidth}px` : '100%',
          tableLayout: enableColumnResizing ? 'fixed' : 'auto',
        }}
      >
        <TableHeader
          table={table}
          enableColumnResizing={enableColumnResizing}
          enableColumnOrdering={false}
          columnStyles={columnStyles}
          defaultOverflow={defaultOverflow}
          stickyHeader={stickyHeader}
          headerCase={headerCase}
          pinnedColumns={pinnedColumns}
        />
        <TableBody
          table={table}
          rowActions={rowActions}
          onRowClick={onRowClick}
          onRowDoubleClick={onRowDoubleClick}
          columnStyles={columnStyles}
          defaultOverflow={defaultOverflow}
          enableExpanding={enableExpanding}
          expandTrigger={expandTrigger}
          renderExpandedRow={renderExpandedRow}
          animateExpansion={animateExpansion}
          getRowSx={getRowSx}
          pinnedColumns={pinnedColumns}
        />
        <TableFooter table={table} totals={totals} pinnedColumns={pinnedColumns} />
      </Table>
    </MuiTableContainer>
  );
}

// Named export for consistency
export {TableContainerComponent as TableContainer};
