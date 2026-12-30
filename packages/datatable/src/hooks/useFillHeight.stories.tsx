import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import type {Meta, StoryObj} from '@storybook/react-vite';
import {useState, type ReactNode} from 'react';
import {expect, userEvent, waitFor, within} from 'storybook/test';

import {DataTable} from '../DataTable';
import {makeOrders, type Order} from '../stories/fixtures';
import type {DataTableColumnDef} from '../types';

const columns: DataTableColumnDef<Order>[] = [
  {id: 'reference', accessorKey: 'reference', header: 'Reference'},
  {id: 'customer', accessorKey: 'customer', header: 'Customer'},
  {id: 'items', accessorKey: 'items', header: 'Items', align: 'right'},
];

// Layout checks for `fillHeight` that jsdom cannot make, since it lays nothing out. They run
// with the other stories and stay out of the sidebar and the docs; the demo is
// `DataTable.stories.tsx`'s `FillHeight`.
const meta = {
  title: 'DataTable/Fill height layouts',
  component: DataTable<Order>,
  tags: ['!dev', '!autodocs'],
  args: {
    columns,
    data: makeOrders(40),
    pageSize: 50,
    fillHeight: true,
    stickyHeader: true,
    enableMobileCardView: false,
    ariaLabel: 'Orders',
  },
} satisfies Meta<typeof DataTable<Order>>;

export default meta;
type Story = StoryObj<typeof meta>;

/** An app shell over the whole window, so nothing Storybook adds around a story counts. */
function Shell({children}: {readonly children: ReactNode}) {
  return (
    <Box
      sx={{
        position: 'fixed',
        inset: 0,
        zIndex: 'modal',
        bgcolor: 'background.paper',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {children}
    </Box>
  );
}

function partsOf(canvasElement: HTMLElement) {
  const table = within(canvasElement).getByRole('table', {name: 'Orders'});
  const box = table.parentElement;
  const paper = table.closest<HTMLElement>('.MuiPaper-root');
  const pager = paper?.lastElementChild;
  if (!box || !paper || !pager) throw new Error('Expected the table in its scroll box, above a pager');
  return {table, box, paper, pager};
}

const bottomOf = (element: Element) => element.getBoundingClientRect().bottom;

/** Long enough for an observer's or an animation frame's measure to have rendered. */
async function settle() {
  for (let frame = 0; frame < 3; frame++) await new Promise((resolve) => requestAnimationFrame(resolve));
}

/** The table's outer element covers the window, as in fullscreen, and the body grows to match. */
export const CoversTheWindow: Story = {
  args: {fillHeight: {wholeRows: false}, containerSx: {position: 'fixed', inset: 0, zIndex: 'modal'}},
  play: async ({canvasElement}) => {
    const {pager} = partsOf(canvasElement);
    await waitFor(() => expect(Math.abs(bottomOf(pager) - window.innerHeight)).toBeLessThanOrEqual(2));
  },
};

/** An expanded row taller than the window scrolls inside the body; the pager stays in view. */
export const TallExpandedRow: Story = {
  args: {
    enableExpanding: true,
    animateExpansion: false,
    renderExpandedRow: () => <Box sx={{height: 1200}}>Detail</Box>,
  },
  render: (args) => (
    <Shell>
      <DataTable {...args} />
    </Shell>
  ),
  play: async ({canvasElement}) => {
    const {box, pager} = partsOf(canvasElement);
    const [first] = within(canvasElement).getAllByRole('button', {name: /^expand row/i});
    if (!first) throw new Error('Expected an expand button on the first row');
    await userEvent.click(first);
    await waitFor(() => expect(box.scrollHeight).toBeGreaterThan(1200));
    await settle();

    await expect(bottomOf(pager)).toBeLessThanOrEqual(window.innerHeight + 1);
    await expect(box.offsetHeight).toBeGreaterThan(240);
  },
};

/** The totals row scrolls with the rows, so the box still ends on a body row's border. */
export const TotalsRow: Story = {
  args: {
    columns: columns.map((column) => (column.id === 'items' ? {...column, meta: {aggregate: 'sum'}} : column)),
  },
  render: (args) => (
    <Shell>
      <DataTable {...args} />
    </Shell>
  ),
  play: async ({canvasElement}) => {
    const {table, box} = partsOf(canvasElement);
    await expect(table.querySelector('tfoot')).toBeInTheDocument();
    await waitFor(() => {
      const top = table.getBoundingClientRect().top;
      const inView = box.clientHeight;
      const gaps = Array.from(table.querySelectorAll('tbody > tr'), (row) => Math.abs(bottomOf(row) - top - inView));
      expect(Math.min(...gaps)).toBeLessThanOrEqual(1);
    });
  },
};

/** The page scrolls in a container, not the window. A measure taken once it has scrolled agrees with the first. */
export const ScrollingContainer: Story = {
  render: (args) => (
    <Shell>
      <Box data-testid="scroller" sx={{flex: 1, minHeight: 0, overflow: 'auto'}}>
        <DataTable {...args} />
        <Box sx={{height: 600}}>More of the page</Box>
      </Box>
    </Shell>
  ),
  play: async ({canvasElement}) => {
    const {box} = partsOf(canvasElement);
    const scroller = within(canvasElement).getByTestId('scroller');
    await settle();
    const before = box.offsetHeight;

    scroller.scrollTop = 200;
    await expect(scroller.scrollTop).toBe(200);
    window.dispatchEvent(new Event('resize'));
    await settle();

    await expect(box.offsetHeight).toBe(before);
  },
};

function BannerShell({children}: {readonly children: ReactNode}) {
  const [hasBanner, setHasBanner] = useState(false);
  return (
    <Shell>
      {hasBanner && <Box sx={{height: 100, flexShrink: 0}}>Scheduled maintenance tonight</Box>}
      <Box sx={{flex: 1, minHeight: 0}}>
        <Button onClick={() => setHasBanner((shown) => !shown)}>Toggle banner</Button>
        {children}
      </Box>
    </Shell>
  );
}

/** In a fixed-height shell a banner moves the table without resizing the page. It fits again, both ways. */
export const BannerAbove: Story = {
  render: (args) => (
    <BannerShell>
      <DataTable {...args} />
    </BannerShell>
  ),
  play: async ({canvasElement}) => {
    const {box, pager} = partsOf(canvasElement);
    const toggle = within(canvasElement).getByRole('button', {name: 'Toggle banner'});
    await settle();
    const before = box.offsetHeight;

    await userEvent.click(toggle);
    await waitFor(() => expect(box.offsetHeight).toBeLessThan(before));
    await expect(bottomOf(pager)).toBeLessThanOrEqual(window.innerHeight + 1);

    await userEvent.click(toggle);
    await waitFor(() => expect(box.offsetHeight).toBe(before));
  },
};

/** Margins under the table, its own and a wrapper's, are kept free. */
export const BottomMargins: Story = {
  args: {fillHeight: {wholeRows: false}, containerSx: {mb: '30px'}},
  render: (args) => (
    <Shell>
      <Box data-testid="scroller" sx={{flex: 1, minHeight: 0, overflow: 'auto'}}>
        <Box sx={{mb: '20px', pb: '1px'}}>
          <DataTable {...args} />
        </Box>
      </Box>
    </Shell>
  ),
  play: async ({canvasElement}) => {
    const {pager} = partsOf(canvasElement);
    const scroller = within(canvasElement).getByTestId('scroller');
    await waitFor(() => expect(Math.abs(bottomOf(pager) + 51 - window.innerHeight)).toBeLessThanOrEqual(3));
    await expect(scroller.scrollHeight).toBeLessThanOrEqual(scroller.clientHeight);
  },
};
