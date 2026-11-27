import type {SxProps, Theme} from '@mui/material';
import {Box, TableCell as MuiTableCell, Tooltip} from '@mui/material';
import type {Cell, Row, Table} from '@tanstack/react-table';
import {useEffect, useRef, useState} from 'react';

import {useTableEditingContext, useTableUI} from '../DataTableContext.hooks';
import {EditableCell} from '../editing/EditableCell';
import type {SxSlot} from '../hooks/useColumnPinning';
import {EMPTY_SX} from '../hooks/useColumnPinning';
import type {CellOverflowMode, DataTableColumnDef, RowData} from '../types';
import {DENSITY_CONFIG} from '../types';
import type {DataTableFeatures} from './features';
import {scheduleMeasure} from './scheduleMeasure';

/**
 * @returns Sx style object for the cell wrapper based on overflow mode.
 */
function computeOverflowStyles(
  truncate: boolean,
  overflowMode: CellOverflowMode,
  maxWidth: number | string | undefined = '100%',
): SxProps<Theme> {
  const isEllipsis = truncate || overflowMode === 'ellipsis';
  const isWrap = !isEllipsis && overflowMode === 'wrap';
  const isTruncate = !isEllipsis && overflowMode === 'truncate';

  return {
    ...(isEllipsis && {
      overflow: 'hidden',
      textOverflow: 'ellipsis',
      whiteSpace: 'nowrap',
      maxWidth,
    }),
    ...(isWrap && {
      wordBreak: 'break-word',
      overflowWrap: 'break-word',
      whiteSpace: 'normal',
    }),
    ...(isTruncate && {
      overflow: 'hidden',
      maxWidth: maxWidth,
    }),
  };
}

interface TableCellProps<TData extends RowData> {
  readonly cell: Cell<DataTableFeatures, TData, unknown>;
  readonly row: Row<DataTableFeatures, TData>;
  readonly table: Table<DataTableFeatures, TData>;
  readonly align?: 'left' | 'center' | 'right';
  readonly truncate?: boolean;
  readonly maxWidth?: number;
  readonly sticky?: 'left' | 'right';
  readonly style?: React.CSSProperties;
  readonly defaultOverflow?: CellOverflowMode;
  /** True when this column is frozen at runtime (see `useColumnPinning`). */
  readonly isPinned?: boolean;
  /** Sticky styles when this column is frozen at runtime. Empty when it is not. */
  readonly pinnedSx?: SxSlot;
}

export function TableCell<TData extends RowData>({
  cell,
  row,
  table,
  align = 'left',
  truncate = false,
  maxWidth,
  sticky,
  style,
  defaultOverflow = 'ellipsis',
  isPinned = false,
  pinnedSx = EMPTY_SX,
}: Readonly<TableCellProps<TData>>) {
  const {density} = useTableUI();
  const {isEditing} = useTableEditingContext<TData>();
  const isRowEditing = isEditing(String(row.original.id));
  const columnDef = cell.column.columnDef as DataTableColumnDef<TData>;
  const densityConfig = DENSITY_CONFIG[density];

  // Determine overflow mode: column-level > global default
  const overflowMode = columnDef.overflow ?? defaultOverflow;

  const cellRef = useRef<HTMLTableCellElement>(null);
  const [mayOverflow, setMayOverflow] = useState(false);
  const [isTooltipOpen, setIsTooltipOpen] = useState(false);
  const cellValue = cell.getValue();
  // Use style prop for width if provided (for live resize updates), otherwise fallback to cell.column.getSize()
  const cellWidth = style?.width ?? cell.column.getSize();

  // Two measurements, on purpose.
  //
  // This one decides only whether a `Tooltip` is mounted at all, which keeps it off the
  // cells that plainly fit: mounting one on every cell nearly triples the cost of a table
  // body (measured at 50x12: 75ms -> 218ms). `cellWidth` is in the deps so a drag-resize
  // re-arms a cell that has just become too narrow.
  //
  // `useHeaderTruncation` also keeps a ResizeObserver on each header, so a width change
  // there re-measures on its own. Cells do not get one: at 50x12 that is 600 observers
  // against the header's 12, so the deps are all that re-arms a cell. `density` is in there
  // because it drives the cell's padding and font size below: without it a cell that fits at
  // comfortable mounts no tooltip, and the compact switch that truncates it can never arm one.
  useEffect(() => {
    if (!truncate && overflowMode !== 'ellipsis' && overflowMode !== 'truncate') return;
    const node = cellRef.current;
    // v8 ignore start: the ref is attached before any effect runs
    if (!node) return;
    // v8 ignore stop

    // Deferred a tick so the read happens against a settled layout rather than cascading a
    // second render out of the commit. The tick is shared: every cell mounted in the same
    // commit reads in one macrotask, so the reads hit one layout and the updates batch into
    // a single render instead of one per cell.
    return scheduleMeasure(() => {
      const element = node.querySelector('.cell-content');
      // v8 ignore start: the cell always renders its `.cell-content` box, so the lookup never misses
      if (element) {
        setMayOverflow(element.scrollWidth > element.clientWidth);
      }
      // v8 ignore stop
    });
  }, [truncate, overflowMode, cellValue, cellWidth, density]);

  // And this one decides whether it actually opens. A width captured once goes stale for
  // reasons the deps above cannot see (the table stretching with the viewport, a web font
  // swapping in), and a stale flag is what puts a tooltip over a value that is fully
  // visible. Re-reading when the pointer arrives costs one layout read per hover and
  // makes the open state always reflect the width the user is actually looking at.
  const handleTooltipOpen = () => {
    const element = cellRef.current?.querySelector('.cell-content');
    if (element && element.scrollWidth > element.clientWidth) {
      setIsTooltipOpen(true);
    }
  };

  const handleTooltipClose = () => setIsTooltipOpen(false);

  // `EditableCell` owns the whole editing path: the built-in text/number/select fields,
  // `editConfig.disabled`, `editConfig.validate`, and a custom `renderEdit` wired to the
  // real save/cancel. It falls through to the normal cell when the row is not editing.
  const content: React.ReactNode = <EditableCell cell={cell} row={row} column={cell.column} table={table} />;

  const overflowStyles: SxProps<Theme> = computeOverflowStyles(truncate, overflowMode, maxWidth);

  // Only text can go in a tooltip. A cell rendered from an object or a custom node has
  // nothing meaningful to repeat, so it gets none.
  const getTooltipText = () => {
    if (typeof cellValue === 'string' || typeof cellValue === 'number') {
      return String(cellValue);
    }
    return '';
  };

  const tooltipText = getTooltipText();
  // No tooltip over an open editor: the field overflows its cell by design.
  const shouldMountTooltip =
    (truncate || overflowMode === 'ellipsis' || overflowMode === 'truncate') &&
    mayOverflow &&
    !isRowEditing &&
    tooltipText !== '';

  // MUI resets a controlled tooltip only through `onClose` (mouseleave, blur, touchend,
  // Escape), never on unmount. A tooltip unmounted while open (the row went into editing, a
  // refetch shortened the value, the column widened) would keep the flag and come back open
  // on its next mount, over a cell nobody is pointing at. Adjusted during render, the same
  // pattern as `TextFilter`.
  if (!shouldMountTooltip && isTooltipOpen) {
    setIsTooltipOpen(false);
  }

  // The tooltip goes straight on the ellipsis box, never on a wrapper element: a wrapper
  // takes over as the layout box and its content-based minimum width stops the box from
  // shrinking, so `text-overflow` never fires. Same rule as `TableHeader`.
  const contentBox = (
    <Box className="cell-content" sx={overflowStyles}>
      {content}
    </Box>
  );

  const wrappedContent = shouldMountTooltip ? (
    <Tooltip
      title={tooltipText}
      placement="top"
      arrow
      open={isTooltipOpen}
      onOpen={handleTooltipOpen}
      onClose={handleTooltipClose}
    >
      {contentBox}
    </Tooltip>
  ) : (
    contentBox
  );

  return (
    <MuiTableCell
      ref={cellRef}
      align={align}
      data-column-id={cell.column.id}
      sx={[
        {
          width: cellWidth,
          minWidth: style?.minWidth ?? columnDef.minSize,
          maxWidth: style?.maxWidth ?? columnDef.maxSize ?? maxWidth,
          p: isRowEditing && columnDef.enableEditing ? 0.5 : densityConfig.cellPadding,
          fontSize: densityConfig.fontSize,
          // Static per-column pinning. Runtime pinning comes in through `pinnedSx`,
          // which is appended after this object and therefore wins.
          ...(sticky &&
            !isPinned && {
              position: 'sticky',
              [sticky]: 0,
              zIndex: 1,
              bgcolor: 'background.paper',
            }),
        },
        pinnedSx,
      ]}
    >
      {wrappedContent}
    </MuiTableCell>
  );
}
