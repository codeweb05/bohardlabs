import {useSyncExternalStore} from 'react';

import type {DataTableUrlState} from '../types';

/** What a server render gets: no URL to read and nowhere to write. */
const serverAdapter: DataTableUrlState = {
  read: () => new URLSearchParams(),
  write: () => undefined,
  subscribe: () => () => undefined,
};

/** The address bar. Every method touches `window` only when called, never at import. */
const browserAdapter: DataTableUrlState = {
  read: () => new URLSearchParams(window.location.search),
  write: (params, {replace}) => {
    const {pathname, hash} = window.location;
    const search = params.toString();
    const query = search ? '?' + search : '';
    const url = pathname + query + hash;
    // `history.state` is kept, so a router's own entry data survives the table's writes.
    if (replace) window.history.replaceState(window.history.state, '', url);
    else window.history.pushState(window.history.state, '', url);
  },
  subscribe: (onChange) => {
    window.addEventListener('popstate', onChange);
    return () => window.removeEventListener('popstate', onChange);
  },
};

// The adapter itself never changes, so there is nothing to subscribe to.
const noSubscription = (): (() => void) => () => undefined;

/**
 * A `urlState` adapter over the browser's address bar, for an app without a router binding of
 * its own. Writes go through `history.pushState` and `replaceState`, keeping the path, the hash
 * and `history.state`; back and forward reach the table through `popstate`.
 *
 * Safe to call during a server render: there it returns an adapter that reads an empty URL and
 * writes nothing, and hydration swaps in the live one, which the table then reads.
 *
 * A router that changes the URL without `popstate` (most of them, on a link click) needs an
 * adapter built on that router instead.
 */
export function useBrowserUrlState(): DataTableUrlState {
  return useSyncExternalStore(
    noSubscription,
    () => browserAdapter,
    () => serverAdapter,
  );
}
