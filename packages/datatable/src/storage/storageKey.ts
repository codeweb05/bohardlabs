/**
 * Prefix for the table's persisted state entries.
 *
 * The component always writes under this prefix; it is not configurable through a prop. The
 * `prefix` argument below exists for the read side, so an app migrating from its own keys
 * can find users' saved page size, sorting and filters under the old name and copy them
 * across rather than silently resetting everyone.
 */
export const DEFAULT_STORAGE_PREFIX = 'dataTableState_';

/**
 * The `localStorage` key a table with this `tableId` persists under.
 *
 * @example
 * ```ts
 * getTableStateStorageKey('orders'); // 'dataTableState_orders'
 *
 * // Copy an app's old entry across once, before the table first mounts.
 * const old = localStorage.getItem(getTableStateStorageKey('orders', 'ordersTable_'));
 * if (old && !localStorage.getItem(getTableStateStorageKey('orders'))) {
 *   localStorage.setItem(getTableStateStorageKey('orders'), old);
 * }
 * ```
 */
export function getTableStateStorageKey(tableId: string, prefix: string = DEFAULT_STORAGE_PREFIX): string {
  return `${prefix}${tableId}`;
}

/**
 * The `localStorage` key holding the tabs a table with `views` has open on this device, unnamed
 * tabs and their search text included.
 *
 * @example
 * ```ts
 * getViewsStorageKey('orders'); // 'dataTableViews_orders'
 * ```
 */
export function getViewsStorageKey(tableId: string): string {
  return `dataTableViews_${tableId}`;
}

/**
 * The `localStorage` key the built-in view store keeps a table's saved views under. Nothing is
 * written there when the table has a `viewStore`.
 *
 * @example
 * ```ts
 * getSavedViewsStorageKey('orders'); // 'dataTableSavedViews_orders'
 * ```
 */
export function getSavedViewsStorageKey(tableId: string): string {
  return `dataTableSavedViews_${tableId}`;
}

/**
 * Removes everything the table keeps in `localStorage` for this `tableId`: the state entry, the
 * open tabs and the saved views of the built-in store. Never throws; storage that is blocked or
 * unavailable is left as it is. Views kept by a `viewStore` are the store's to delete.
 *
 * A mounted table writes its state again as it changes and when it unmounts, so call this while
 * no table with the id is mounted, for example when another user signs in.
 *
 * @example
 * ```ts
 * for (const tableId of ['orders', 'customers']) clearTableStorage(tableId);
 * ```
 */
export function clearTableStorage(tableId: string): void {
  for (const key of [getTableStateStorageKey(tableId), getViewsStorageKey(tableId), getSavedViewsStorageKey(tableId)]) {
    try {
      localStorage.removeItem(key);
    } catch {
      // Blocked or unavailable storage holds nothing this page can clear.
    }
  }
}
