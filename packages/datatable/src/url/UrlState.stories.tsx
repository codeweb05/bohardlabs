import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import type {Meta, StoryObj} from '@storybook/react-vite';
import {useState, useSyncExternalStore} from 'react';
import {expect, screen, userEvent, waitFor, within} from 'storybook/test';

import {DataTable} from '../DataTable';
import {makeOrders, STATUS_OPTIONS, type Order} from '../stories/fixtures';
import type {DataTableColumnDef, DataTableUrlState} from '../types';
import {useBrowserUrlState} from './useBrowserUrlState';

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

/** The keys these stories' table owns, cleared from the real URL around the Browser story. */
const TABLE_KEYS = ['q', 'sort', 'page', 'size', 'status'];

/**
 * A history stack in memory, standing in for a router: the table writes through `adapter`,
 * and Back and Forward step through the entries and tell the table, as `popstate` would.
 */
function createMemoryHistory(initial: string) {
  const entries = [initial];
  let index = 0;
  const tableListeners = new Set<() => void>();
  const viewListeners = new Set<() => void>();
  const notifyView = () => {
    for (const listener of viewListeners) listener();
  };
  const step = (by: number) => {
    const next = index + by;
    if (next < 0 || next >= entries.length) return;
    index = next;
    notifyView();
    for (const listener of tableListeners) listener();
  };

  const adapter: DataTableUrlState = {
    read: () => new URLSearchParams(entries[index]),
    write: (params, {replace}) => {
      if (replace) {
        entries[index] = params.toString();
      } else {
        entries.splice(index + 1, entries.length, params.toString());
        index += 1;
      }
      notifyView();
    },
    subscribe: (listener) => {
      tableListeners.add(listener);
      return () => tableListeners.delete(listener);
    },
  };

  return {
    adapter,
    back: () => step(-1),
    forward: () => step(1),
    snapshot: () => `${index}/${entries.length}/${entries[index] ?? ''}`,
    subscribeView: (listener: () => void) => {
      viewListeners.add(listener);
      return () => viewListeners.delete(listener);
    },
  };
}

function InMemoryDemo({initial}: {readonly initial: string}) {
  const [history] = useState(() => createMemoryHistory(initial));
  const snapshot = useSyncExternalStore(history.subscribeView, history.snapshot);
  const [position, length, search] = snapshot.split('/');
  const at = Number(position);

  return (
    <Stack spacing={2}>
      <Stack direction="row" spacing={1} sx={{alignItems: 'center'}}>
        <Button variant="outlined" size="small" onClick={history.back} disabled={at === 0}>
          Back
        </Button>
        <Button variant="outlined" size="small" onClick={history.forward} disabled={at >= Number(length) - 1}>
          Forward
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
      <DataTable
        columns={columns}
        data={ORDERS}
        pageSize={5}
        enableFilterChips
        urlState={history.adapter}
        ariaLabel="Orders"
      />
    </Stack>
  );
}

function BrowserDemo() {
  const urlState = useBrowserUrlState();
  return <DataTable columns={columns} data={ORDERS} pageSize={5} urlState={urlState} ariaLabel="Orders" />;
}

/** Removes the table's keys from the story iframe's URL, leaving Storybook's own. */
function clearTableKeys(): void {
  const params = new URLSearchParams(window.location.search);
  for (const key of TABLE_KEYS) params.delete(key);
  const search = params.toString();
  window.history.replaceState(
    window.history.state,
    '',
    search ? window.location.pathname + '?' + search : window.location.pathname,
  );
}

const meta = {
  title: 'DataTable/URL state',
  component: DataTable<Order>,
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component: [
          'With `urlState`, the table keeps its search, sort, filters and page in the URL, so a link',
          'opens the same view and back and forward step through it. The table imports no router:',
          'it reads and writes through a small adapter. `useBrowserUrlState()` is the built-in one,',
          'over `history`; an app with a router writes its own in a few lines.',
        ].join(' '),
      },
    },
  },
  args: {columns, data: ORDERS, ariaLabel: 'Orders'},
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

/**
 * An in-memory adapter with a pretend address bar. A filter and a page change each add a
 * history entry; typing a search replaces the current one and resets the page, so Back does
 * not walk through every keystroke. Back and Forward reach the table through `subscribe`.
 */
export const InMemory: Story = {
  render: () => <InMemoryDemo initial="" />,
  play: async ({canvasElement}) => {
    const canvas = within(canvasElement);
    const bar = () => canvas.getByRole('status', {name: 'Address bar'});

    await chooseStatus(canvasElement, 'Pending');
    await waitFor(() => expect(bar()).toHaveTextContent('/orders?status=pending'));

    await userEvent.click(canvas.getByRole('button', {name: 'Next page'}));
    await waitFor(() => expect(bar()).toHaveTextContent('/orders?status=pending&page=2'));

    await userEvent.type(canvas.getByPlaceholderText(/search all columns/i), 'acme');
    await waitFor(() => expect(bar()).toHaveTextContent('/orders?q=acme&status=pending'));

    await userEvent.click(canvas.getByRole('button', {name: 'Back'}));
    await waitFor(() => expect(bar()).toHaveTextContent('/orders?status=pending'));
    await userEvent.click(canvas.getByRole('button', {name: 'Back'}));
    await waitFor(() => expect(bar().textContent).toBe('/orders'));
    // Every status again, from the first page.
    await expect(await canvas.findByText('SW-1001')).toBeInTheDocument();
    await expect(canvas.getByText('Page 1 of 8')).toBeInTheDocument();
  },
};

/**
 * A link someone shared: cancelled orders, newest reference first, second page. The table
 * opens on exactly that view and leaves the URL as it was.
 */
export const SharedLink: Story = {
  render: () => <InMemoryDemo initial="sort=-reference&status=cancelled&page=2" />,
  play: async ({canvasElement}) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('button', {name: /^Remove filter: Status .*Cancelled$/})).toBeInTheDocument();
    await expect(canvas.getByRole('columnheader', {name: /Reference/})).toHaveAttribute('aria-sort', 'descending');
    await expect(canvas.getByText('Page 2 of 2')).toBeInTheDocument();
    await expect(canvas.getByText('SW-1019')).toBeInTheDocument();
    await expect(canvas.getByRole('status', {name: 'Address bar'}).textContent).toBe(
      '/orders?sort=-reference&status=cancelled&page=2',
    );
  },
};

/**
 * `useBrowserUrlState()` against this story's own frame. Filter, then use the browser's Back:
 * the table follows `popstate` and shows every order again. Storybook's own params stay put.
 */
export const Browser: Story = {
  render: () => <BrowserDemo />,
  beforeEach: () => {
    clearTableKeys();
    return clearTableKeys;
  },
  play: async ({canvasElement}) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('SW-1001')).toBeInTheDocument();

    await chooseStatus(canvasElement, 'Delivered');
    await waitFor(() => expect(new URLSearchParams(window.location.search).get('status')).toBe('delivered'));
    await waitFor(() => expect(canvas.queryByText('SW-1001')).not.toBeInTheDocument());

    window.history.back();
    await waitFor(() => expect(new URLSearchParams(window.location.search).has('status')).toBe(false));
    await expect(await canvas.findByText('SW-1001')).toBeInTheDocument();
  },
};
