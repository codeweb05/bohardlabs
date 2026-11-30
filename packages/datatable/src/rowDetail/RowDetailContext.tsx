import {createContext, useContext} from 'react';

/** What a row, a card or a row action needs to know about the detail panel. */
export interface RowDetailLink {
  /** The row the panel shows, by id. */
  readonly openId: string | null;
  /** The row the panel the user closed was on. It stays reachable by focus, at `tabIndex` -1. */
  readonly returnId: string | null;
  /** Focus goes back to `returnId` on its next render: the panel has just slid out. */
  readonly refocus: (() => void) | undefined;
  /** Opens the panel on a row of the current page, by id. `undefined` without `renderRowDetail`. */
  readonly open: ((rowId: string) => void) | undefined;
}

const CLOSED: RowDetailLink = {openId: null, returnId: null, refocus: undefined, open: undefined};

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

/**
 * The ref for a row's or a card's element: it scrolls into view as the panel opens on it, and
 * takes focus back once when the panel closes. `refocus` then turns itself off, so the row
 * coming back after a page change does not take focus again. The scroll is a module function,
 * so that ref only changes, and only runs, when the row becomes the open one.
 */
export function rowDetailRef<T extends HTMLElement>(
  link: RowDetailLink,
  rowId: string,
): ((node: T) => () => void) | undefined {
  if (link.openId === rowId) return scrollIntoView;
  const {refocus} = link;
  if (refocus && link.returnId === rowId) {
    return (node: T) => {
      node.focus();
      refocus();
      return detach;
    };
  }
  return undefined;
}
