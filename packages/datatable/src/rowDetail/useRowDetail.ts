import {useEffect, useState} from 'react';

import {isDevelopment} from '../isDevelopment';
import {
  IDLE,
  PAGE_CROSSING_TIMEOUT_MS,
  pageCrossing,
  rowDetailIndex,
  type PageCrossing,
  type StepDirection,
} from './rowDetailMath';

/** A row on the current page, by the id the table gave it. */
export interface RowDetailRow<TData> {
  readonly id: string;
  readonly original: TData;
}

export interface UseRowDetailOptions<TData> {
  /** `renderRowDetail` is set. */
  readonly enabled: boolean;
  /** The rows on the current page, in the order the user sees them. */
  readonly rows: readonly RowDetailRow<TData>[];
  readonly pageIndex: number;
  readonly pageSize: number;
  /** How many rows there are across every page (`rowDetailTotal`). */
  readonly total: number;
  /** The server pages the rows (`manualPagination`). */
  readonly manual: boolean;
  /** The consumer passed `getRowId`. */
  readonly hasRowId: boolean;
  readonly loading: boolean;
  readonly error: boolean;
  /** Changes when the user changes filters, search or sort, which closes the panel. */
  readonly queryKey: string;
  readonly setPageIndex: (pageIndex: number) => void;
}

/** The row the panel shows. */
export interface OpenRowDetail<TData> {
  readonly id: string;
  /** The row's latest record, or the last copy shown when a refetch dropped it. */
  readonly row: TData;
  /** Its 1-based place in the whole list, or `null` when it is no longer on the page. */
  readonly index: number | null;
}

export interface RowDetailState<TData> {
  /** `null` while the panel is closed. */
  readonly current: OpenRowDetail<TData> | null;
  readonly total: number;
  /** A step crossed a page and the next page has not arrived yet. */
  readonly pending: boolean;
  readonly canPrevious: boolean;
  readonly canNext: boolean;
  readonly open: (row: RowDetailRow<TData>) => void;
  readonly close: () => void;
  /** Moves one row, crossing into the neighbouring page at either end. A no-op when it cannot. */
  readonly step: (direction: StepDirection) => void;
}

interface Shown<TData> {
  readonly id: string;
  readonly row: TData;
}

/** Which ways the panel can step from the row at `index`. */
function reach(index: number | null, total: number, crossing: PageCrossing) {
  const pending = crossing.status === 'pending';
  const blocked = crossing.status === 'settled' ? crossing.blocked : null;
  return {
    pending,
    canPrevious: index !== null && index > 1 && !pending && blocked !== 'previous',
    canNext: index !== null && index < total && !pending && blocked !== 'next',
  };
}

/**
 * The open detail row, tracked by id so a refetch that replaces every row object keeps the panel
 * on the same record, and the stepping across page boundaries, client and server alike.
 */
export function useRowDetail<TData>(options: UseRowDetailOptions<TData>): RowDetailState<TData> {
  const {enabled, rows, pageIndex, pageSize, total, manual, hasRowId, loading, error, queryKey, setPageIndex} = options;
  const [shown, setShown] = useState<Shown<TData> | null>(null);
  const [crossing, setCrossing] = useState<PageCrossing>(IDLE);
  const [seenQuery, setSeenQuery] = useState(queryKey);

  const indexIds = enabled && manual && !hasRowId;
  useEffect(() => {
    if (indexIds && isDevelopment()) {
      console.warn(
        '[DataTable] `renderRowDetail` with `manualPagination` needs `getRowId`, or a refetch that reorders the rows can move the detail panel to another record.',
      );
    }
  }, [indexIds]);

  // A different list from the user's own filters, search or sort: what was open is not in it.
  if (seenQuery !== queryKey) {
    setSeenQuery(queryKey);
    setShown(null);
    setCrossing(IDLE);
  }

  const ids = rows.map(({id}) => id);
  const at = shown ? ids.indexOf(shown.id) : -1;
  const live = rows[at];
  // Keep the copy current, so a later refetch that drops the row leaves its latest record on screen.
  if (shown && live && live.original !== shown.row) setShown({id: shown.id, row: live.original});

  if (crossing.status === 'pending') {
    const next = pageCrossing(crossing, {type: 'data', pageIndex, rowIds: ids, loading, error});
    if (next.status === 'settled') {
      const arrived = rows.find(({id}) => id === next.openId);
      if (arrived) {
        setShown({id: arrived.id, row: arrived.original});
        setCrossing(IDLE);
      } else setCrossing(next);
    }
  }

  // `placeholderData` can hold the old rows under the new page index, so count from the page they came from.
  const page = crossing.status === 'idle' ? pageIndex : crossing.fromPage;
  const index = at === -1 ? null : rowDetailIndex({pageIndex: page, pageSize, indexOnPage: at});
  const {pending, canPrevious, canNext} = reach(index, total, crossing);

  useEffect(() => {
    if (!pending) return;
    const timer = setTimeout(
      () => setCrossing((current) => pageCrossing(current, {type: 'timeout'})),
      PAGE_CROSSING_TIMEOUT_MS,
    );
    return () => clearTimeout(timer);
  }, [pending]);

  const open = (row: RowDetailRow<TData>) => {
    setShown({id: row.id, row: row.original});
    setCrossing(IDLE);
  };

  const close = () => {
    setShown(null);
    setCrossing(IDLE);
  };

  const step = (direction: StepDirection) => {
    if (direction === 'next' ? !canNext : !canPrevious) return;
    const by = direction === 'next' ? 1 : -1;
    const neighbour = rows[at + by];
    if (neighbour) {
      open(neighbour);
      return;
    }
    // A step is only allowed from a row on this page, so the page has a first row.
    const firstIdBefore = rows[0].id;
    setCrossing(pageCrossing(crossing, {type: 'start', direction, fromPage: pageIndex, firstIdBefore}));
    setPageIndex(pageIndex + by);
  };

  return {
    current: shown && {id: shown.id, row: shown.row, index},
    total,
    pending,
    canPrevious,
    canNext,
    open,
    close,
    step,
  };
}
