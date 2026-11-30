/**
 * `clearTableStorage` and the view keys, against what a real table writes: the state entry, the
 * open tabs and the saved views of the built-in store. An app calls it when another user signs
 * in on the same browser, so nothing the last one searched for is left behind.
 */
import {screen, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

import {DataTable} from './DataTable';
import {DEFAULT_LABELS as L} from './i18n';
import {
  clearTableStorage,
  getSavedViewsStorageKey,
  getTableStateStorageKey,
  getViewsStorageKey,
} from './storage/storageKey';
import {generateTestRoles, render, type TestRole} from './test/test-utils';
import type {DataTableColumnDef} from './types';

const rows = generateTestRoles(12);
const columns: DataTableColumnDef<TestRole>[] = [{id: 'name', accessorKey: 'name', header: 'Name'}];

const keysOf = (tableId: string) => [
  getTableStateStorageKey(tableId),
  getViewsStorageKey(tableId),
  getSavedViewsStorageKey(tableId),
];

/** A table that searched for "secret" and saved it as a named view. */
async function writeViews(tableId: string) {
  const user = userEvent.setup();
  const view = render(<DataTable tableId={tableId} views columns={columns} data={rows} ariaLabel="Roles" />);
  await user.type(screen.getByRole('textbox', {name: L.globalSearch}), 'secret');
  // The search box reports after its debounce; name the tab once the search is in it.
  await waitFor(() => expect(localStorage.getItem(getViewsStorageKey(tableId))).toContain('secret'));
  await user.dblClick(screen.getByRole('tab', {name: L.untitledView}));
  await user.type(screen.getByRole('textbox', {name: L.viewName}), 'Mine{Enter}');
  await waitFor(() => expect(localStorage.getItem(getSavedViewsStorageKey(tableId))).toContain('secret'));
  view.unmount();
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('clearTableStorage', () => {
  it('names the keys the table writes', () => {
    expect(keysOf('orders')).toEqual(['dataTableState_orders', 'dataTableViews_orders', 'dataTableSavedViews_orders']);
  });

  it('removes every key a table with views wrote, and leaves other tables alone', async () => {
    await writeViews('orders');
    await writeViews('customers');
    for (const key of [...keysOf('orders'), ...keysOf('customers')]) {
      expect(localStorage.getItem(key)).toContain('secret');
    }

    clearTableStorage('orders');

    for (const key of keysOf('orders')) expect(localStorage.getItem(key)).toBeNull();
    for (const key of keysOf('customers')) expect(localStorage.getItem(key)).toContain('secret');
  });

  it('opens on a fresh unnamed tab with no search after a clear', async () => {
    await writeViews('orders');
    clearTableStorage('orders');
    render(<DataTable tableId="orders" views columns={columns} data={rows} ariaLabel="Roles" />);
    expect(screen.getByRole('tab', {name: L.untitledView})).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByRole('tab', {name: 'Mine'})).not.toBeInTheDocument();
    expect(screen.getByRole('textbox', {name: L.globalSearch})).toHaveValue('');
  });

  it('does not throw when storage is blocked, and still tries every key', () => {
    const removeItem = vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    expect(() => clearTableStorage('orders')).not.toThrow();
    expect(removeItem.mock.calls.map(([key]) => key)).toEqual(keysOf('orders'));
  });
});
