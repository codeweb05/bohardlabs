import {useEffect, useRef, useState} from 'react';

import {IDLE, PAGE_CROSSING_TIMEOUT_MS, pageCrossing, type PageCrossing, type StepDirection} from './rowDetailMath';

/** A row on the current page, by the id the table gave it. */
export interface RowDetailRow<TData> {
  readonly id: string;
  readonly original: TData;
}

export interface UseRowDetailOptions<TData> {
  /** The rows on the current page, in the order the user sees them. */
  readonly rows: readonly RowDetailRow<TData>[];
  readonly pageIndex: number;
  /** How many rows the panel can step through on the pages before `pageIndex`. */
  readonly rowsBefore: (pageIndex: number) => number;
  /** How many rows there are across every page (`rowDetailTotal`). */
  readonly total: number;
  readonly loading: boolean;
  readonly error: boolean;
  /** Changes when the user changes filters, search or sort, which closes the panel. */
  readonly queryKey: string;
  readonly setPageIndex: (pageIndex: number) => void;
  /** The open row's id from the app, `null` for closed. `undefined` leaves the panel to itself. */
  readonly controlledId?: string | null;
  /** The record for a `controlledId` that is not on the page. */
  readonly fallbackRow?: TData;
  /** Each change of the open row the panel made itself, not one `controlledId` made. */
  readonly onChange?: (id: string | null, row: TData | null) => void;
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

/** The row for an id from the app: on the page, else the record the app fetched for it. */
function findShown<TData>(
  rows: readonly RowDetailRow<TData>[],
  fallbackRow: TData | undefined,
  id: string | null | undefined,
): Shown<TData> | null {
  if (id === null || id === undefined) return null;
  const row = rows.find((candidate) => candidate.id === id)?.original ?? fallbackRow;
  return row === undefined ? null : {id, row};
}

/**
 * Follows the id the app passes: the panel moves whenever it changes, whatever it showed. An id
 * whose row is not here yet waits, and opens once the row or its record arrives. Returns the
 * waiting id, or null.
 */
function useFollowApp<TData>(
  controlledId: string | null | undefined,
  find: (id: string | null | undefined) => Shown<TData> | null,
  queryChanged: boolean,
  show: (next: Shown<TData> | null) => void,
): string | null {
  const [seenId, setSeenId] = useState(controlledId);
  const [waiting, setWaiting] = useState(() => (controlledId && !find(controlledId) ? controlledId : null));

  if (controlledId !== undefined && seenId !== controlledId) {
    setSeenId(controlledId);
    const next = find(controlledId);
    show(next);
    setWaiting(controlledId !== null && !next ? controlledId : null);
    return waiting;
  }
  if (queryChanged) {
    if (waiting !== null) setWaiting(null);
    return null;
  }
  const arrived = waiting === null ? null : find(waiting);
  if (arrived) {
    show(arrived);
    setWaiting(null);
  }
  return waiting;
}

/** Tells the app about each move the panel made, once: a refetch that replaces the record is no move. */
function useReportMoves<TData>(
  shown: Shown<TData> | null,
  controlledId: string | null | undefined,
  waiting: string | null,
  onChange: ((id: string | null, row: TData | null) => void) | undefined,
) {
  const shownId = shown?.id ?? null;
  const shownRow = shown?.row ?? null;
  const told = useRef<string | null>(controlledId ?? null);
  useEffect(() => {
    if (waiting !== null || shownId === told.current) return;
    told.current = shownId;
    // The app's own move needs no echo.
    if (controlledId !== undefined && shownId === controlledId) return;
    onChange?.(shownId, shownRow);
  }, [shownId, shownRow, controlledId, waiting, onChange]);
}

/**
 * The open detail row, tracked by id so a refetch that replaces every row object keeps the panel
 * on the same record, and the stepping across page boundaries, client and server alike.
 */
export function useRowDetail<TData>(options: UseRowDetailOptions<TData>): RowDetailState<TData> {
  const {rows, pageIndex, rowsBefore, total, loading, error, queryKey, setPageIndex} = options;
  const {controlledId, fallbackRow, onChange} = options;
  const find = (id: string | null | undefined) => findShown(rows, fallbackRow, id);
  const [shown, setShown] = useState<Shown<TData> | null>(() => find(controlledId));
  const [crossing, setCrossing] = useState<PageCrossing>(IDLE);
  const [seenQuery, setSeenQuery] = useState(queryKey);
  // A different list from the user's own filters, search or sort: what was open is not in it.
  const queryChanged = seenQuery !== queryKey;
  if (queryChanged) {
    setSeenQuery(queryKey);
    setShown(null);
    setCrossing(IDLE);
  }
  const waiting = useFollowApp(controlledId, find, queryChanged, (next) => {
    setShown(next);
    setCrossing(IDLE);
  });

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
  const index = at === -1 ? null : rowsBefore(page) + at + 1;
  const {pending, canPrevious, canNext} = reach(index, total, crossing);

  useEffect(() => {
    if (!pending) return;
    const timer = setTimeout(
      () => setCrossing((current) => pageCrossing(current, {type: 'timeout'})),
      PAGE_CROSSING_TIMEOUT_MS,
    );
    return () => clearTimeout(timer);
  }, [pending]);

  useReportMoves(shown, controlledId, waiting, onChange);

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
