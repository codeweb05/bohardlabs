import type {PaginationState, Table} from '@tanstack/react-table';
import {useState} from 'react';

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
}

export interface TableRowDetail<TData> {
  readonly detail: RowDetailState<TData>;
  readonly link: RowDetailLink;
  /** The panel has slid out: focus goes back to the row the user closed it on. */
  readonly onExited: () => void;
}

/** The detail panel fed from the live table, and the link its rows, cards and actions read. */
export function useTableRowDetail<TData extends RowData>(
  options: UseTableRowDetailOptions<TData>,
): TableRowDetail<TData> {
  // The rows come off the stable `table`, so a compiled cache would keep the previous page.
  'use no memo';
  const {enabled, table, pagination, manualPagination, totalRows, loading, error, queryKey} = options;
  const rows: RowDetailRow<TData>[] = table.getRowModel().rows.map(({id, original}) => ({id, original}));

  const detail = useRowDetail({
    rows,
    pageIndex: pagination.pageIndex,
    pageSize: pagination.pageSize,
    total: rowDetailTotal({
      manual: manualPagination,
      totalRows,
      filteredCount: table.getFilteredRowModel().rows.length,
    }),
    loading,
    error,
    queryKey,
    setPageIndex: (pageIndex) => table.setPageIndex(pageIndex),
  });

  const openId = detail.current?.id ?? null;
  // Focus goes back to the row only when the user closed the panel, not when a new search did.
  const [closedOn, setClosedOn] = useState<string | null>(null);
  const [returnId, setReturnId] = useState<string | null>(null);
  const [refocusing, setRefocusing] = useState(false);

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
            const {id, original} = table.getRow(rowId);
            open({id, original});
          }
        : undefined,
    },
    onExited: () => {
      setReturnId(closedOn);
      setRefocusing(true);
    },
  };
}
