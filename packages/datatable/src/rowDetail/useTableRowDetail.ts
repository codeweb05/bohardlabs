import type {PaginationState, Row, Table} from '@tanstack/react-table';
import {useState, type RefObject} from 'react';

import type {DataTableFeatures} from '../core/features';
import type {RowData} from '../types';
import type {RowDetailLink} from './RowDetailContext';
import {rowDetailTotal} from './rowDetailMath';
import {useRowDetail, type RowDetailRow, type RowDetailState} from './useRowDetail';

export interface UseTableRowDetailOptions<TData extends RowData> {
  /** `renderRowDetail` is set. */
  readonly enabled: boolean;
  readonly table: Table<DataTableFeatures, TData>;
  readonly pagination: PaginationState;
  readonly manualPagination: boolean;
  readonly totalRows: number | undefined;
  readonly loading: boolean;
  readonly error: boolean;
  /** Changes with the user's filters, search, sort or tab, each of which closes the panel. */
  readonly queryKey: string;
  /** Takes focus when the panel closes without the user, or after the row it was on has gone. */
  readonly container: RefObject<HTMLElement | null>;
  /** `rowDetailId`, `rowDetailRow` and `onRowDetailChange`. */
  readonly controlledId?: string | null;
  readonly fallbackRow?: TData;
  readonly onChange?: (id: string | null, row: TData | null) => void;
}

/** Group header rows hold no record of their own, so the panel steps over them. */
const steppable = <TData extends RowData>(row: Row<DataTableFeatures, TData>) => !row.getIsGrouped();

export interface TableRowDetail<TData> {
  readonly detail: RowDetailState<TData>;
  readonly link: RowDetailLink;
  /** The panel has slid out: focus goes back to the row the user closed it on, else to the table. */
  readonly onExited: () => void;
}

/** The detail panel fed from the live table, and the link its rows, cards and actions read. */
export function useTableRowDetail<TData extends RowData>(
  options: UseTableRowDetailOptions<TData>,
): TableRowDetail<TData> {
  // The rows come off the stable `table`, so a compiled cache would keep the previous page.
  'use no memo';
  const {enabled, table, pagination, manualPagination, totalRows, loading, error, queryKey, container} = options;
  const {controlledId, fallbackRow, onChange} = options;
  const rows: RowDetailRow<TData>[] = table
    .getRowModel()
    .rows.filter(steppable)
    .map(({id, original}) => ({id, original}));
  // Every row the pager slices, group headers and expanded children included, so the index and
  // the total count the same rows the panel steps through.
  const all = table.getPrePaginatedRowModel().rows;
  const {pageSize} = pagination;

  const detail = useRowDetail({
    rows,
    pageIndex: pagination.pageIndex,
    rowsBefore: manualPagination
      ? (pageIndex) => pageIndex * pageSize
      : (pageIndex) => all.slice(0, pageIndex * pageSize).filter(steppable).length,
    total: rowDetailTotal({
      manual: manualPagination,
      totalRows,
      filteredCount: all.filter(steppable).length,
    }),
    loading,
    error,
    queryKey,
    setPageIndex: (pageIndex) => table.setPageIndex(pageIndex),
    controlledId: enabled ? controlledId : undefined,
    fallbackRow,
    onChange,
  });

  const openId = detail.current?.id ?? null;
  // Focus goes back to the row only when the user closed the panel, not when a new search did.
  const [closedOn, setClosedOn] = useState<string | null>(null);
  const [returnId, setReturnId] = useState<string | null>(null);
  const [refocusing, setRefocusing] = useState(false);
  // Opened again, by the user or by the app: focus no longer belongs to the row it last closed on.
  if (openId !== null && closedOn !== null) setClosedOn(null);

  const open = (row: RowDetailRow<TData>) => {
    setClosedOn(null);
    setReturnId(null);
    setRefocusing(false);
    detail.open(row);
  };

  const close = () => {
    setClosedOn(openId);
    detail.close();
  };

  return {
    detail: {...detail, open, close},
    link: {
      openId,
      returnId,
      refocus: refocusing ? () => setRefocusing(false) : undefined,
      open: enabled
        ? (rowId) => {
            // Read the table now: a row action can call this after a refetch has dropped the row.
            const row = table.getRowModel().rows.find((candidate) => candidate.id === rowId && steppable(candidate));
            if (row) open({id: row.id, original: row.original});
          }
        : undefined,
    },
    onExited: () => {
      // Back to the row the user closed it on. A new search closed it, or the row has gone: the table.
      if (closedOn !== null && rows.some(({id}) => id === closedOn)) {
        setReturnId(closedOn);
        setRefocusing(true);
        return;
      }
      setReturnId(null);
      setRefocusing(false);
      // Focusable only from here on, so a table without the panel keeps its click focus as it was.
      container.current?.setAttribute('tabindex', '-1');
      container.current?.focus();
    },
  };
}
