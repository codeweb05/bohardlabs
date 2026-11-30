/** Which way the detail panel steps through the rows. */
export type StepDirection = 'next' | 'previous';

/** The 1-based position of a row in the whole list, as the user sees it sorted and filtered. */
export function rowDetailIndex({
  pageIndex,
  pageSize,
  indexOnPage,
}: {
  readonly pageIndex: number;
  readonly pageSize: number;
  readonly indexOnPage: number;
}): number {
  return pageIndex * pageSize + indexOnPage + 1;
}

/** How many rows the panel steps through: the server's count when it pages, else the rows the filters keep. */
export function rowDetailTotal({
  manual,
  totalRows,
  filteredCount,
}: {
  readonly manual: boolean;
  readonly totalRows: number | undefined;
  readonly filteredCount: number;
}): number {
  // The same rule as the pager, so the panel and the pager never disagree on the size.
  return manual ? (totalRows ?? filteredCount) : filteredCount;
}

/** The parts of a keyboard event the step keys read. Both DOM and React events have them. */
export type StepKeyEvent = Pick<KeyboardEvent, 'key' | 'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'target'>;

/** Controls that use these keys themselves, so a form inside the panel keeps working. */
const OWNS_KEYS =
  'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="slider"], [role="listbox"]';

const STEPS: Readonly<Record<string, StepDirection>> = {
  j: 'next',
  J: 'next',
  ArrowDown: 'next',
  k: 'previous',
  K: 'previous',
  ArrowUp: 'previous',
};

/** The direction a key steps in, or `null` when it is not a step key or belongs to a control. */
export function isStepKey(event: StepKeyEvent): StepDirection | null {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return null;
  if (event.target instanceof Element && event.target.closest(OWNS_KEYS)) return null;
  return STEPS[event.key] ?? null;
}

/** How long the panel waits for the next page before it gives up and lets the user step again. */
export const PAGE_CROSSING_TIMEOUT_MS = 10_000;

/**
 * Where a step across a page boundary stands. `pending` waits for the next page's rows;
 * `settled` says which row to open, or, with `openId: null`, that the page came back empty or
 * failed and stepping further in `blocked` is off until the user does something else.
 */
export type PageCrossing =
  | {readonly status: 'idle'}
  | {
      readonly status: 'pending';
      readonly direction: StepDirection;
      readonly fromPage: number;
      readonly firstIdBefore: string | null;
    }
  | {
      readonly status: 'settled';
      readonly openId: string | null;
      readonly blocked: StepDirection | null;
      /** The page the step started on, which the open row still counts from while stepping is blocked. */
      readonly fromPage: number;
    };

export type PageCrossingEvent =
  | {
      readonly type: 'start';
      readonly direction: StepDirection;
      readonly fromPage: number;
      readonly firstIdBefore: string | null;
    }
  | {
      readonly type: 'data';
      readonly pageIndex: number;
      readonly rowIds: readonly string[];
      readonly loading: boolean;
      readonly error: boolean;
    }
  | {readonly type: 'timeout'}
  | {readonly type: 'reset'};

export const IDLE: PageCrossing = {status: 'idle'};

export function pageCrossing(state: PageCrossing, event: PageCrossingEvent): PageCrossing {
  switch (event.type) {
    case 'start':
      return {
        status: 'pending',
        direction: event.direction,
        fromPage: event.fromPage,
        firstIdBefore: event.firstIdBefore,
      };
    case 'reset':
      return IDLE;
    case 'timeout':
      return state.status === 'pending' ? IDLE : state;
    case 'data': {
      if (state.status !== 'pending' || event.loading) return state;
      const {direction, fromPage} = state;
      if (event.error) return {status: 'settled', openId: null, blocked: direction, fromPage};
      // `placeholderData` keeps the old page's rows under the new index, so a changed index
      // alone does not say the new page is here. Its first row being different does.
      if (event.pageIndex === state.fromPage || event.rowIds[0] === state.firstIdBefore) return state;
      const openId = direction === 'next' ? event.rowIds[0] : event.rowIds.at(-1);
      if (openId === undefined) return {status: 'settled', openId: null, blocked: direction, fromPage};
      return {status: 'settled', openId, blocked: null, fromPage};
    }
  }
}
