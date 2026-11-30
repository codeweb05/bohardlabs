import {createContext, useContext} from 'react';

/** What a row, a card or a row action needs to know about the detail panel. */
export interface RowDetailLink {
  /** The row the panel shows, by id. */
  readonly openId: string | null;
  /** The row that gets focus back once the panel the user closed has slid out. */
  readonly returnId: string | null;
  /** Opens the panel on a row of the current page, by id. `undefined` without `renderRowDetail`. */
  readonly open: ((rowId: string) => void) | undefined;
}

const CLOSED: RowDetailLink = {openId: null, returnId: null, open: undefined};

const RowDetailContext = createContext<RowDetailLink>(CLOSED);

export const RowDetailProvider = RowDetailContext.Provider;

export function useRowDetailLink(): RowDetailLink {
  return useContext(RowDetailContext);
}

/** What a click on the row does: the consumer's `onRowClick` when there is one, else open the panel. */
export function rowOpener(onClick: (() => void) | undefined, link: RowDetailLink, rowId: string) {
  if (onClick) return onClick;
  const {open} = link;
  return open && (() => open(rowId));
}

// Returning a cleanup tells React to call it on detach rather than calling the ref with `null`.
const detach = () => {};

const scrollIntoView = (node: HTMLElement) => {
  node.scrollIntoView({block: 'nearest'});
  return detach;
};

const focus = (node: HTMLElement) => {
  node.focus();
  return detach;
};

/**
 * The ref for a row's or a card's element: it scrolls into view as the panel opens on it, and
 * takes focus back when the panel closes. Module functions, so the ref only changes, and only
 * runs, when the row becomes the open one or the one to return to.
 */
export function rowDetailRef<T extends HTMLElement>(
  link: RowDetailLink,
  rowId: string,
): ((node: T) => () => void) | undefined {
  if (link.openId === rowId) return scrollIntoView;
  if (link.returnId === rowId) return focus;
  return undefined;
}
