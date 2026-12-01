/**
 * The table inside a host app's chrome, built on MUI's clipped-drawer recipe: a permanent nav
 * drawer at `zIndex.drawer` and a fixed app bar one layer over it, at `zIndex.drawer + 1`.
 * Whatever the table lays over the page (fullscreen, the filter panel) has to sit above both,
 * or the bar covers its heading and toolbar and the drawer its left columns.
 *
 * jsdom stacks nothing, so each test compares the computed `z-index` of the layers.
 */
import AppBar from '@mui/material/AppBar';
import Drawer from '@mui/material/Drawer';
import Toolbar from '@mui/material/Toolbar';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it} from 'vitest';

import {DataTable} from './DataTable';
import {DEFAULT_LABELS as L} from './i18n';
import type {TestRole} from './test/test-utils';
import {generateTestRoles, parentOf, render, screen, waitFor} from './test/test-utils';
import type {DataTableColumnDef} from './types';

const columns: DataTableColumnDef<TestRole>[] = [
  {id: 'name', accessorKey: 'name', header: 'Name'},
  {
    id: 'roleType',
    accessorKey: 'roleType',
    header: 'Type',
    filterConfig: {type: 'select', options: [{value: 'admin', label: 'Admin'}]},
  },
];

function HostApp() {
  return (
    <>
      <AppBar data-testid="host-app-bar" position="fixed" sx={{zIndex: (theme) => theme.zIndex.drawer + 1}}>
        <Toolbar>Host</Toolbar>
      </AppBar>
      <Drawer variant="permanent">Navigation</Drawer>
      <DataTable columns={columns} data={generateTestRoles(3)} enableDisplayMenu />
    </>
  );
}

const layer = (element: Element) => Number(getComputedStyle(element).zIndex);

function hostLayers() {
  const bar = layer(screen.getByTestId('host-app-bar'));
  // The drawer's text sits straight in its paper, the layer MUI stacks.
  const nav = layer(screen.getByText('Navigation'));
  // Sanity: the recipe's own numbers under the default theme.
  expect([nav, bar]).toEqual([1200, 1201]);
  return Math.max(bar, nav);
}

// Cleared before each test rather than after: the table exits fullscreen as it unmounts, which runs after an afterEach.
beforeEach(() => {
  for (const key of ['fullscreenEnabled', 'fullscreenElement', 'exitFullscreen']) Reflect.deleteProperty(document, key);
  Reflect.deleteProperty(document.documentElement, 'requestFullscreen');
});

describe('the table inside a host app bar and nav drawer', () => {
  it('opens the filter panel above the app bar and the nav drawer', async () => {
    const user = userEvent.setup();
    render(<HostApp />);
    const chrome = hostLayers();

    await user.click(screen.getByRole('button', {name: /^Filters/}));
    const panel = await screen.findByRole('dialog');
    // The panel is the drawer's paper; the modal root that holds it carries the layer.
    expect(layer(parentOf(panel))).toBeGreaterThan(chrome);
  });

  it('covers the app bar and the nav drawer in fullscreen, and keeps its own menu above it', async () => {
    let fullscreenElement: Element | null = null;
    const change = (element: Element | null) => {
      fullscreenElement = element;
      document.dispatchEvent(new Event('fullscreenchange'));
      return Promise.resolve();
    };
    Object.defineProperty(document, 'fullscreenEnabled', {configurable: true, value: true});
    Object.defineProperty(document, 'fullscreenElement', {configurable: true, get: () => fullscreenElement});
    Object.defineProperty(document, 'exitFullscreen', {configurable: true, value: () => change(null)});
    Object.defineProperty(document.documentElement, 'requestFullscreen', {
      configurable: true,
      value: () => change(document.documentElement),
    });
    const user = userEvent.setup();
    render(<HostApp />);
    const chrome = hostLayers();
    const paper = () => parentOf(screen.getByTestId('data-table-content'));

    await user.click(screen.getByRole('button', {name: L.display}));
    await user.click(await screen.findByRole('menuitem', {name: L.fullscreen}));
    await waitFor(() => expect(paper()).toHaveStyle({position: 'fixed'}));
    expect(layer(paper())).toBeGreaterThan(chrome);

    // The table's own menus portal to the modal layer, which stays above the fullscreen table.
    await user.click(screen.getByRole('button', {name: L.display}));
    const menu = await screen.findByRole('menu');
    // The menu list sits in the popover's paper, inside the popover root that carries the layer.
    expect(layer(parentOf(parentOf(menu)))).toBeGreaterThan(layer(paper()));
  });
});
