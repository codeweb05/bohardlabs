import type {Theme} from '@mui/material';
import {Box, Button, TextField, ThemeProvider, Typography, createTheme} from '@mui/material';
import type {Decorator, Meta, StoryObj} from '@storybook/react-vite';
import {useEffect, useState} from 'react';
import {expect, fn, screen, userEvent, waitFor, within} from 'storybook/test';

import {DataTable} from '../DataTable';
import {makeOrders, type Order} from '../stories/fixtures';
import type {DataTableColumnDef, DataTableProps, ServerTableState} from '../types';

const ORDERS = makeOrders(40);
const PAGE_SIZE = 10;

const columns: DataTableColumnDef<Order>[] = [
  {id: 'reference', accessorKey: 'reference', header: 'Reference', size: 120, mobileOrder: 0},
  {id: 'customer', accessorKey: 'customer', header: 'Customer', size: 180, mobileOrder: 1},
  {id: 'status', accessorKey: 'status', header: 'Status', size: 140, mobileOrder: 2},
  {id: 'placedAt', accessorKey: 'placedAt', header: 'Placed', size: 120, mobileOrder: 3},
];

/** The body a consumer would render: here, the order's fields as a list. */
function OrderDetail({order}: {readonly order: Order}) {
  return (
    <Box component="dl" sx={{m: 0, display: 'grid', gridTemplateColumns: 'auto 1fr', columnGap: 2, rowGap: 1}}>
      {(
        [
          ['Customer', order.customer],
          ['Status', order.status],
          ['Items', String(order.items)],
          ['Total', `$${order.total.toFixed(2)}`],
          ['Placed', order.placedAt],
        ] as const
      ).map(([term, value]) => (
        <Box key={term} sx={{display: 'contents'}}>
          <Typography component="dt" variant="body2" sx={{color: 'text.secondary'}}>
            {term}
          </Typography>
          <Typography component="dd" variant="body2" sx={{m: 0}}>
            {value}
          </Typography>
        </Box>
      ))}
    </Box>
  );
}

const renderRowDetail = (order: Order) => <OrderDetail order={order} />;

/** A table row by its reference. */
const rowOf = (canvasElement: HTMLElement, reference: string) =>
  within(canvasElement).getByRole('row', {name: new RegExp(`^${reference} `), hidden: true});

const panel = () => screen.findByRole('dialog', {name: 'Row detail'});

async function closeWithEscape() {
  await userEvent.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
}

/**
 * A server that takes 300 ms per page and, like `placeholderData`, keeps the previous page on
 * screen until the next one lands.
 */
function ServerDemo(props: Partial<DataTableProps<Order>>) {
  const [requested, setRequested] = useState(0);
  const [shown, setShown] = useState(0);
  const fetching = requested !== shown;

  useEffect(() => {
    if (!fetching) return;
    const timer = setTimeout(() => setShown(requested), 300);
    return () => clearTimeout(timer);
  }, [fetching, requested]);

  return (
    <DataTable
      columns={columns}
      data={ORDERS.slice(shown * PAGE_SIZE, (shown + 1) * PAGE_SIZE)}
      totalRows={ORDERS.length}
      manualPagination
      pageSize={PAGE_SIZE}
      getRowId={(order) => order.id}
      isFetching={fetching}
      onServerStateChange={(state: ServerTableState) => setRequested(state.pagination.pageIndex)}
      renderRowDetail={renderRowDetail}
      ariaLabel="Orders"
      {...props}
    />
  );
}

/**
 * A page at `/orders/:orderId` as a router would drive it: the param is the open row, and the
 * panel writes its own moves back. `found` stands in for the record the app fetches by id.
 */
function RoutedDemo({initialId = null}: {readonly initialId?: string | null}) {
  const [orderId, setOrderId] = useState<string | null>(initialId);
  const found = ORDERS.find((order) => order.id === orderId);
  return (
    <Box sx={{display: 'flex', flexDirection: 'column', gap: 2}}>
      <Box sx={{display: 'flex', gap: 2, alignItems: 'center'}}>
        <Typography component="output" aria-label="Route" variant="body2">
          {orderId ? `/orders/${orderId}` : '/orders'}
        </Typography>
        <Button onClick={() => setOrderId('order-35')}>Link to SW-1034</Button>
      </Box>
      <ServerDemo rowDetailId={orderId} rowDetailRow={found} onRowDetailChange={(id) => setOrderId(id)} />
    </Box>
  );
}

const routeOf = (canvasElement: HTMLElement) =>
  within(canvasElement).getByRole('status', {name: 'Route', hidden: true});

// The card layout is chosen by the theme's `sm` breakpoint. Raising it past any screen puts
// the test run, whatever its window, on the layout a phone gets.
const phoneTheme = (outer: Theme): Theme => ({
  ...outer,
  breakpoints: createTheme({breakpoints: {values: {xs: 0, sm: 100_000, md: 100_001, lg: 100_002, xl: 100_003}}})
    .breakpoints,
});

const onPhone: Decorator = (Story) => (
  <ThemeProvider theme={phoneTheme}>
    <Story />
  </ThemeProvider>
);

const meta = {
  title: 'DataTable/Row detail',
  component: DataTable<Order>,
  parameters: {
    layout: 'padded',
    controls: {include: ['renderRowDetail', 'rowDetailPosition', 'rowDetailTitle', 'rowDetailId', 'getRowId']},
    docs: {
      controls: {include: ['renderRowDetail', 'rowDetailPosition', 'rowDetailTitle', 'rowDetailId', 'getRowId']},
      description: {
        component: [
          'With `renderRowDetail`, a row click opens the row in a panel beside the table, so a list',
          'can be worked through without leaving it. J or the down arrow steps to the next row and',
          'K or the up arrow to the previous one, across pages; Escape closes the panel and puts',
          'focus back on the row. The panel follows the row by its id: `row.id` by default, or',
          '`getRowId` when the identity lives elsewhere.',
        ].join(' '),
      },
    },
  },
  args: {
    columns,
    data: ORDERS,
    pageSize: PAGE_SIZE,
    getRowId: (order: Order) => order.id,
    renderRowDetail,
    ariaLabel: 'Orders',
  },
} satisfies Meta<typeof DataTable<Order>>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * The panel on the right, 480 px wide. Stepping past the last row of a page turns the page,
 * and the count runs across every page. Closing puts focus back on the row the panel ended on.
 */
export const Right: Story = {
  play: async ({canvasElement}) => {
    await userEvent.click(within(canvasElement).getByText('SW-1000'));
    const dialog = within(await panel());
    await expect(dialog.getByRole('heading', {name: 'SW-1000'})).toBeInTheDocument();
    await expect(dialog.getByText('1 of 40')).toBeInTheDocument();

    for (let step = 0; step < 9; step++) await userEvent.keyboard('j');
    await expect(dialog.getByText('10 of 40')).toBeInTheDocument();
    await userEvent.keyboard('j');
    await expect(await dialog.findByText('11 of 40')).toBeInTheDocument();
    await expect(within(canvasElement).getByText('Page 2 of 4')).toBeInTheDocument();

    await closeWithEscape();
    await waitFor(() => expect(rowOf(canvasElement, 'SW-1010')).toHaveFocus());
  },
};

/** `rowDetailPosition="bottom"` opens the panel over the lower half of the screen. */
export const Bottom: Story = {
  args: {rowDetailPosition: 'bottom'},
  play: async ({canvasElement}) => {
    await userEvent.click(within(canvasElement).getByText('SW-1001'));
    const dialog = within(await panel());
    await userEvent.keyboard('{ArrowDown}');
    await expect(dialog.getByText('3 of 40')).toBeInTheDocument();
    await userEvent.click(dialog.getByRole('button', {name: 'Previous row'}));
    await expect(dialog.getByText('2 of 40')).toBeInTheDocument();

    await userEvent.click(dialog.getByRole('button', {name: 'Close'}));
    await waitFor(() => expect(rowOf(canvasElement, 'SW-1001')).toHaveFocus());
  },
};

/**
 * Server paging, with each page taking 300 ms. Next from the last row asks for the next page
 * and shows progress until its first row arrives; the old page staying on screen meanwhile
 * does not fool it. Previous crosses back the same way.
 */
export const ServerPaging: Story = {
  render: () => <ServerDemo />,
  play: async ({canvasElement}) => {
    await userEvent.click(within(canvasElement).getByText('SW-1009'));
    const dialog = within(await panel());
    await expect(dialog.getByText('10 of 40')).toBeInTheDocument();

    await userEvent.click(dialog.getByRole('button', {name: 'Next row'}));
    await expect(await dialog.findByRole('heading', {name: 'SW-1010'})).toBeInTheDocument();
    await expect(dialog.getByText('11 of 40')).toBeInTheDocument();

    await userEvent.click(dialog.getByRole('button', {name: 'Previous row'}));
    await expect(await dialog.findByRole('heading', {name: 'SW-1009'})).toBeInTheDocument();
    await expect(dialog.getByText('10 of 40')).toBeInTheDocument();
  },
};

/**
 * With `onRowClick` set, the row click stays the consumer's. The panel then opens from a row
 * action, through the context every action handler gets as its second argument.
 */
export const FromRowAction: Story = {
  args: {
    onRowClick: fn(),
    rowActions: [{id: 'details', label: 'Open details', onClick: (_order, {openRowDetail}) => openRowDetail()}],
  },
  play: async ({args, canvasElement}) => {
    await userEvent.click(within(canvasElement).getByText('SW-1002'));
    await expect(args.onRowClick).toHaveBeenCalledWith(ORDERS[2]);
    await expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await userEvent.click(within(rowOf(canvasElement, 'SW-1002')).getByRole('button', {name: 'Actions'}));
    await userEvent.click(await screen.findByRole('menuitem', {name: 'Open details'}));
    await expect(within(await panel()).getByRole('heading', {name: 'SW-1002'})).toBeInTheDocument();
    await closeWithEscape();
  },
};

/**
 * On a phone the panel takes the whole screen, and a tap on a card opens it. Closing puts
 * focus back on the card.
 */
export const Mobile: Story = {
  parameters: {layout: 'fullscreen'},
  globals: {viewport: {value: 'iphone14', isRotated: false}},
  decorators: [onPhone],
  args: {data: ORDERS.slice(0, 4)},
  play: async ({canvasElement}) => {
    const card = await within(canvasElement).findByRole('group', {name: 'SW-1000'});
    await userEvent.click(within(card).getByText('Placed:'));
    const dialog = await panel();
    await expect(dialog).toHaveStyle({width: `${window.innerWidth}px`});

    await userEvent.click(within(dialog).getByRole('button', {name: 'Close'}));
    await waitFor(() => expect(card).toHaveFocus());
  },
};

/** A field inside the panel keeps its keys: typing J or K there writes them, it does not step. */
export const FormInsidePanel: Story = {
  args: {
    renderRowDetail: (order: Order) => (
      <Box sx={{display: 'flex', flexDirection: 'column', gap: 2}}>
        <OrderDetail order={order} />
        <TextField label="Note" size="small" />
      </Box>
    ),
  },
  play: async ({canvasElement}) => {
    await userEvent.click(within(canvasElement).getByText('SW-1000'));
    const dialog = within(await panel());
    const note = dialog.getByRole('textbox', {name: 'Note'});
    await userEvent.type(note, 'jk');

    await expect(note).toHaveValue('jk');
    await expect(dialog.getByText('1 of 40')).toBeInTheDocument();
    await closeWithEscape();
  },
};

/**
 * `rowDetailId` and `onRowDetailChange` keep a route in step with the panel. A deep link opens
 * the panel on load; a click, a step across a server page and Escape each write the route back.
 */
export const ControlledByRoute: Story = {
  render: () => <RoutedDemo initialId="order-3" />,
  play: async ({canvasElement}) => {
    const dialog = within(await panel());
    await expect(dialog.getByRole('heading', {name: 'SW-1002'})).toBeInTheDocument();
    await expect(dialog.getByText('3 of 40')).toBeInTheDocument();
    await closeWithEscape();
    await expect(routeOf(canvasElement)).toHaveTextContent('/orders');
    await waitFor(() => expect(rowOf(canvasElement, 'SW-1002')).toHaveFocus());

    await userEvent.click(within(canvasElement).getByText('SW-1009'));
    await expect(routeOf(canvasElement)).toHaveTextContent('/orders/order-10');
    await userEvent.keyboard('j');
    await expect(await within(await panel()).findByRole('heading', {name: 'SW-1010'})).toBeInTheDocument();
    // SW-1010 opens the next server page; the route follows once that page has loaded.
    await waitFor(() => expect(routeOf(canvasElement)).toHaveTextContent('/orders/order-11'));
  },
};

/**
 * A deep link to a row on another page opens on the record the app fetched, passed as
 * `rowDetailRow`. Its place in the list is not known on this page, so the count shows a dash.
 */
export const DeepLinkToAnotherPage: Story = {
  render: () => <RoutedDemo />,
  play: async ({canvasElement}) => {
    await userEvent.click(within(canvasElement).getByRole('button', {name: 'Link to SW-1034'}));
    const dialog = within(await panel());
    await expect(dialog.getByRole('heading', {name: 'SW-1034'})).toBeInTheDocument();
    await expect(dialog.getByText('- of 40')).toBeInTheDocument();
    await expect(dialog.getByRole('button', {name: 'Next row'})).toBeDisabled();
  },
};
