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

/** The tabs open on this device, with `views` on. Private: neither view key is exported. */
export function getDeviceRecordStorageKey(tableId: string): string {
  return `dataTableViews_${tableId}`;
}

/** The saved views, when the table keeps them itself because no `viewStore` was given. */
export function getSavedViewsStorageKey(tableId: string): string {
  return `dataTableSavedViews_${tableId}`;
}
