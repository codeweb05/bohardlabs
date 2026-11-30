import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import type {Meta, StoryObj} from '@storybook/react-vite';
import {useState, useSyncExternalStore} from 'react';
import {expect, screen, userEvent, waitFor, within} from 'storybook/test';

import {DataTable} from '../DataTable';
import {getDeviceRecordStorageKey, getSavedViewsStorageKey, getTableStateStorageKey} from '../storage/storageKey';
import {makeOrders, STATUS_OPTIONS, type Order} from '../stories/fixtures';
import type {DataTableColumnDef, DataTableUrlState, DataTableViewStore, SavedView} from '../types';

const ORDERS = makeOrders(40);

const columns: DataTableColumnDef<Order>[] = [
  {id: 'reference', accessorKey: 'reference', header: 'Reference', size: 120},
  {id: 'customer', accessorKey: 'customer', header: 'Customer', size: 180},
  {
    id: 'status',
    accessorKey: 'status',
    header: 'Status',
    size: 140,
    filterConfig: {type: 'select', options: STATUS_OPTIONS},
  },
  {id: 'placedAt', accessorKey: 'placedAt', header: 'Placed', size: 120},
];

/** Every key a table with views writes for `tableId`, so each story starts on a clean device. */
function clearTable(tableId: string): void {
  localStorage.removeItem(getTableStateStorageKey(tableId));
  localStorage.removeItem(getDeviceRecordStorageKey(tableId));
  localStorage.removeItem(getSavedViewsStorageKey(tableId));
}

/** A `beforeEach` that clears the table's keys before the story and again after it. */
function freshDevice(tableId: string) {
  return () => {
    clearTable(tableId);
    return () => clearTable(tableId);
  };
}

/** A store kept in memory, standing in for a backend. Its first save rejects, as a network error would. */
function createFlakyStore(): DataTableViewStore {
  const views = new Map<string, SavedView>();
  let failures = 1;
  return {
    list: () => Promise.resolve([...views.values()]),
    save: (_tableId, view) => {
      if (failures > 0) {
        failures -= 1;
        return Promise.reject(new Error('Network error'));
      }
      views.set(view.id, view);
      return Promise.resolve(view);
    },
    remove: (_tableId, viewId) => {
      views.delete(viewId);
      return Promise.resolve();
    },
  };
}

/** An address bar in memory: the table writes through `adapter`, and the bar shows the result. */
function createAddress(initial: string) {
  let search = initial;
  const listeners = new Set<() => void>();
  const adapter: DataTableUrlState = {
    read: () => new URLSearchParams(search),
    write: (params) => {
      search = params.toString();
      for (const listener of listeners) listener();
    },
    // Only the table writes here, so there is nothing to tell it.
    subscribe: () => () => undefined,
  };
  return {
    adapter,
    snapshot: () => search,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

const URL_TABLE_ID = 'storybook-views-url';

function UrlDemo() {
  const [address, setAddress] = useState(() => createAddress(''));
  const [loads, setLoads] = useState(0);
  const search = useSyncExternalStore(address.subscribe, address.snapshot);

  return (
    <Stack spacing={2}>
      <Stack direction="row" spacing={1} sx={{alignItems: 'center'}}>
        <Button
          variant="outlined"
          size="small"
          onClick={() => {
            setAddress(createAddress('status=cancelled'));
            setLoads((count) => count + 1);
          }}
        >
          Open a shared link
        </Button>
        <Box
          component="output"
          aria-label="Address bar"
          sx={{
            flex: 1,
            px: 1.5,
            py: 0.75,
            border: 1,
            borderColor: 'divider',
            borderRadius: 1,
            fontFamily: 'monospace',
            color: 'text.secondary',
          }}
        >
          {search ? '/orders?' + search : '/orders'}
        </Box>
      </Stack>
      {/* A new address is a new page load: the table mounts again and reads the link. */}
      <DataTable
        key={loads}
        tableId={URL_TABLE_ID}
        views
        columns={columns}
        data={ORDERS}
        pageSize={5}
        enableFilterChips
        urlState={address.adapter}
        ariaLabel="Orders"
      />
    </Stack>
  );
}

function FlakyStoreDemo({tableId}: {readonly tableId: string}) {
  const [store] = useState(createFlakyStore);
  return (
    <DataTable
      tableId={tableId}
      views
      viewStore={store}
      columns={columns}
      data={ORDERS}
      pageSize={5}
      ariaLabel="Orders"
    />
  );
}

const meta = {
  title: 'DataTable/Saved views',
  component: DataTable<Order>,
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component: [
          'With `views` and a `tableId`, the table keeps named views of its filters, sort and column',
          'layout, shown as tabs above the toolbar. Every change lands in the tab in front and, for a',
          'named view, reaches the store after a short delay. Views live in localStorage by default;',
          'pass `viewStore` to keep them on a backend instead.',
        ].join(' '),
      },
    },
  },
  args: {columns, data: ORDERS, pageSize: 5, views: true, ariaLabel: 'Orders'},
} satisfies Meta<typeof DataTable<Order>>;

export default meta;
type Story = StoryObj<typeof meta>;

async function chooseStatus(canvasElement: HTMLElement, label: string) {
  await userEvent.click(within(canvasElement).getByRole('button', {name: /^Filters/}));
  const drawer = within(await screen.findByRole('dialog'));
  await userEvent.click(drawer.getByRole('combobox', {name: 'Status'}));
  await userEvent.click(await screen.findByRole('option', {name: label}));
  await userEvent.click(drawer.getByRole('button', {name: 'Close'}));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
}

/** Double-clicks a tab and types its new name. */
async function rename(canvasElement: HTMLElement, tab: HTMLElement, name: string) {
  await userEvent.dblClick(tab);
  const field = await within(canvasElement).findByRole('textbox', {name: 'View name'});
  await userEvent.type(field, name + '{Enter}');
  await expect(await within(canvasElement).findByRole('tab', {name})).toBeInTheDocument();
}

/** Picks an item from the menu of the tab in front. */
async function viewMenu(canvasElement: HTMLElement, item: string) {
  await userEvent.click(within(canvasElement).getByRole('button', {name: 'View options'}));
  await userEvent.click(await screen.findByRole('menuitem', {name: item}));
  await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
}

function tabNames(canvasElement: HTMLElement): string[] {
  return within(canvasElement)
    .getAllByRole('tab')
    .map((tab) => tab.textContent ?? '');
}

const LOCAL_TABLE_ID = 'storybook-views-local';

/**
 * The local store. Add a tab with +, name it with a double-click, then filter: the change saves
 * itself. Duplicate it, make the copy the default (it gains a star), close it with no prompt
 * since it is saved, and bring it back from the saved views menu.
 */
export const LocalStore: Story = {
  args: {tableId: LOCAL_TABLE_ID},
  beforeEach: freshDevice(LOCAL_TABLE_ID),
  play: async ({canvasElement}) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByRole('tab')).toHaveLength(1);

    await userEvent.click(canvas.getByRole('button', {name: 'New view'}));
    await waitFor(() => expect(canvas.getAllByRole('tab')).toHaveLength(2));
    const draft = canvas.getAllByRole('tab')[1];
    await expect(draft).toHaveAttribute('aria-selected', 'true');
    await rename(canvasElement, draft, 'Pending orders');
    await expect(await canvas.findByText('Saved')).toBeInTheDocument();

    await chooseStatus(canvasElement, 'Pending');
    await waitFor(
      () => {
        const stored = localStorage.getItem(getSavedViewsStorageKey(LOCAL_TABLE_ID)) ?? '';
        expect(stored).toContain('pending');
      },
      {timeout: 3000},
    );
    await expect(canvas.getByText('Saved')).toBeInTheDocument();

    await viewMenu(canvasElement, 'Duplicate');
    const copy = await canvas.findByRole('tab', {name: 'Pending orders copy'});
    await expect(copy).toHaveAttribute('aria-selected', 'true');

    await viewMenu(canvasElement, 'Set as default');
    await expect(await within(copy).findByRole('img', {name: 'Default view'})).toBeInTheDocument();

    await viewMenu(canvasElement, 'Close tab');
    await waitFor(() => expect(canvas.queryByRole('tab', {name: /Pending orders copy/})).not.toBeInTheDocument());
    await expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await userEvent.click(canvas.getByRole('button', {name: 'Saved views'}));
    const menu = within(await screen.findByRole('dialog', {name: 'Saved views'}));
    const notOpen = within(menu.getByRole('list', {name: 'Not open'}));
    await userEvent.click(notOpen.getByRole('button', {name: 'Pending orders copy'}));
    await expect(await canvas.findByRole('tab', {name: /^Pending orders copy/})).toHaveAttribute(
      'aria-selected',
      'true',
    );
  },
};

const CLOSE_TABLE_ID = 'storybook-views-close';

/**
 * Closing a view that was never named asks first, since its filters and layout would be lost.
 * "Name it" starts a rename instead, with focus in the name field; "Discard" closes the tab.
 */
export const CloseUnnamed: Story = {
  args: {tableId: CLOSE_TABLE_ID},
  beforeEach: freshDevice(CLOSE_TABLE_ID),
  play: async ({canvasElement}) => {
    const canvas = within(canvasElement);

    await userEvent.click(canvas.getByRole('button', {name: 'New view'}));
    await waitFor(() => expect(canvas.getAllByRole('tab')).toHaveLength(2));
    // Cancel hands focus back to the menu button, which opened the dialog.
    await viewMenu(canvasElement, 'Close tab');
    const cancel = within(await screen.findByRole('dialog', {name: 'Close and discard "Untitled view"?'}));
    await userEvent.click(cancel.getByRole('button', {name: 'Cancel'}));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(canvas.getByRole('button', {name: 'View options'})).toHaveFocus());
    await expect(canvas.getAllByRole('tab')).toHaveLength(2);

    // "Name it" puts focus in the name field, and the dialog closing does not take it back.
    await viewMenu(canvasElement, 'Close tab');
    const ask = within(await screen.findByRole('dialog', {name: 'Close and discard "Untitled view"?'}));
    await userEvent.click(ask.getByRole('button', {name: 'Name it'}));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const field = await canvas.findByRole('textbox', {name: 'View name'});
    await waitFor(() => expect(field).toHaveFocus());
    await userEvent.type(field, 'Kept{Enter}');
    await expect(await canvas.findByRole('tab', {name: 'Kept'})).toBeInTheDocument();
    await expect(canvas.getAllByRole('tab')).toHaveLength(2);

    await userEvent.click(canvas.getByRole('button', {name: 'New view'}));
    await waitFor(() => expect(canvas.getAllByRole('tab')).toHaveLength(3));
    await viewMenu(canvasElement, 'Close tab');
    const again = within(await screen.findByRole('dialog', {name: 'Close and discard "Untitled view"?'}));
    await userEvent.click(again.getByRole('button', {name: 'Discard'}));
    await waitFor(() => expect(canvas.getAllByRole('tab')).toHaveLength(2));
    await expect(canvas.getByRole('tab', {name: 'Kept'})).toBeInTheDocument();
  },
};

const DELETE_TABLE_ID = 'storybook-views-delete';

/** Deleting a view asks first, then removes it from the store: its tab goes, and so does its menu entry. */
export const DeleteView: Story = {
  args: {tableId: DELETE_TABLE_ID},
  beforeEach: freshDevice(DELETE_TABLE_ID),
  play: async ({canvasElement}) => {
    const canvas = within(canvasElement);

    await userEvent.click(canvas.getByRole('button', {name: 'New view'}));
    await waitFor(() => expect(canvas.getAllByRole('tab')).toHaveLength(2));
    await rename(canvasElement, canvas.getAllByRole('tab')[1], 'Old view');
    await expect(await canvas.findByText('Saved')).toBeInTheDocument();

    await viewMenu(canvasElement, 'Delete view');
    const ask = within(await screen.findByRole('dialog', {name: 'Delete "Old view"?'}));
    await userEvent.click(ask.getByRole('button', {name: 'Delete view'}));
    await waitFor(() => expect(canvas.queryByRole('tab', {name: 'Old view'})).not.toBeInTheDocument());
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    await userEvent.click(canvas.getByRole('button', {name: 'Saved views'}));
    const menu = within(await screen.findByRole('dialog', {name: 'Saved views'}));
    await expect(menu.queryByRole('button', {name: 'Old view'})).not.toBeInTheDocument();
    await expect(menu.queryByRole('list', {name: 'Not open'})).not.toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
  },
};

const REMOTE_TABLE_ID = 'storybook-views-remote';

/**
 * A `viewStore` whose first save fails. The indicator turns into a retry button, and retrying
 * sends the view again.
 */
export const RemoteStoreFails: Story = {
  render: () => <FlakyStoreDemo tableId={REMOTE_TABLE_ID} />,
  beforeEach: freshDevice(REMOTE_TABLE_ID),
  play: async ({canvasElement}) => {
    const canvas = within(canvasElement);

    await rename(canvasElement, canvas.getByRole('tab'), 'Team view');
    const retry = await canvas.findByRole('button', {name: 'Not saved, retry'});
    await userEvent.click(retry);
    await expect(await canvas.findByText('Saved')).toBeInTheDocument();
    await expect(canvas.queryByRole('button', {name: 'Not saved, retry'})).not.toBeInTheDocument();
  },
};

/**
 * Views with `urlState`. The address follows the tab in front, as a replace, so Back does not
 * step through tab switches. A shared link that matches no open tab opens in a new draft
 * beside the tabs already there.
 */
export const WithUrlState: Story = {
  render: () => <UrlDemo />,
  beforeEach: freshDevice(URL_TABLE_ID),
  play: async ({canvasElement}) => {
    const canvas = within(canvasElement);
    const bar = () => canvas.getByRole('status', {name: 'Address bar'});

    await chooseStatus(canvasElement, 'Pending');
    await waitFor(() => expect(bar()).toHaveTextContent('/orders?status=pending'));

    await userEvent.click(canvas.getByRole('button', {name: 'New view'}));
    await waitFor(() => expect(canvas.getAllByRole('tab')).toHaveLength(2));
    await waitFor(() => expect(bar().textContent).toBe('/orders'));

    await userEvent.click(canvas.getAllByRole('tab')[0]);
    await waitFor(() => expect(bar()).toHaveTextContent('/orders?status=pending'));

    await userEvent.click(canvas.getByRole('button', {name: 'Open a shared link'}));
    await waitFor(() => expect(canvas.getAllByRole('tab')).toHaveLength(3));
    await expect(canvas.getAllByRole('tab')[2]).toHaveAttribute('aria-selected', 'true');
    await expect(await canvas.findByRole('button', {name: /^Remove filter: Status .*Cancelled$/})).toBeInTheDocument();
    await expect(bar()).toHaveTextContent('/orders?status=cancelled');
  },
};

const REORDER_TABLE_ID = 'storybook-views-reorder';

/**
 * Tabs move by drag and drop, and from the keyboard through the tab menu's "Move left" and
 * "Move right". Focus returns to the menu button afterwards.
 */
export const KeyboardReorder: Story = {
  args: {tableId: REORDER_TABLE_ID},
  beforeEach: freshDevice(REORDER_TABLE_ID),
  play: async ({canvasElement}) => {
    const canvas = within(canvasElement);

    await rename(canvasElement, canvas.getByRole('tab'), 'First');
    await userEvent.click(canvas.getByRole('button', {name: 'New view'}));
    await waitFor(() => expect(canvas.getAllByRole('tab')).toHaveLength(2));
    await rename(canvasElement, canvas.getAllByRole('tab')[1], 'Second');

    await userEvent.click(canvas.getByRole('tab', {name: 'First'}));
    await expect(canvas.getByRole('tab', {name: 'First'})).toHaveAttribute('aria-selected', 'true');

    const options = canvas.getByRole('button', {name: 'View options'});
    options.focus();
    await userEvent.keyboard('{Enter}');
    const move = await screen.findByRole('menuitem', {name: 'Move right'});
    move.focus();
    await userEvent.keyboard('{Enter}');

    await waitFor(() => expect(tabNames(canvasElement)).toEqual(['Second', 'First']));
    await waitFor(() => expect(options).toHaveFocus());
  },
};
