/**
 * The "Saved views" menu: every stored view, split by whether it already has a tab, with a
 * search over both groups. Where a newly opened tab lands is the device reducer's job
 * (`deviceRecord.test.ts`); here it is enough that the menu asks for the right view.
 */
import {within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import {DataTableLabelsProvider} from '../i18n';
import {render, screen, waitFor} from '../test/test-utils';
import type {SavedView, SavedViewState} from '../types';
import type {DeviceTab} from './deviceRecord';
import {SavedViewsMenu} from './SavedViewsMenu';

const STATE: SavedViewState = {version: 1, sorting: [], columnFilters: [], globalFilter: '', pageSize: 25};

const VIEWS: SavedView[] = [
  {id: 'a', name: 'Failed jobs', isDefault: false, state: STATE},
  {id: 'b', name: 'This week', isDefault: true, state: STATE},
  {id: 'c', name: 'Archived orders', isDefault: false, state: STATE},
  {id: 'd', name: 'Weekly report', isDefault: false, state: STATE},
];

const TABS: DeviceTab[] = [
  {id: 'a', name: 'Failed jobs', stored: true, state: STATE},
  {id: 'draft', name: null, stored: false, state: STATE},
];

async function openMenu() {
  const user = userEvent.setup();
  const callbacks = {onActivate: vi.fn(), onOpen: vi.fn()};
  const view = render(<SavedViewsMenu views={VIEWS} tabs={TABS} {...callbacks} />);
  await user.click(screen.getByRole('button', {name: 'Saved views'}));
  await screen.findByRole('dialog', {name: 'Saved views'});
  return {user, ...view, ...callbacks, callbacks};
}

const group = (name: string) => screen.getByRole('list', {name});
const entries = (name: string) =>
  within(group(name))
    .getAllByRole('button')
    .map((entry) => entry.textContent);
const menuClosed = async () => waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

describe('SavedViewsMenu', () => {
  it('groups views into Not open and Open in tabs', async () => {
    await openMenu();
    expect(screen.getByRole('textbox', {name: 'Find a view'})).toHaveFocus();
    expect(entries('Not open')).toEqual(['This week', 'Archived orders', 'Weekly report']);
    expect(entries('Open in tabs')).toEqual(['Failed jobs', 'Untitled view']);
  });

  it('opens a not-open view in a new tab at the end and activates it', async () => {
    const {user, onOpen, onActivate} = await openMenu();
    await user.click(within(group('Not open')).getByRole('button', {name: 'Archived orders'}));
    expect(onOpen).toHaveBeenCalledWith(VIEWS[2]);
    expect(onActivate).not.toHaveBeenCalled();
    await menuClosed();
  });

  it("activates an open view's tab", async () => {
    const {user, onOpen, onActivate} = await openMenu();
    await user.click(within(group('Open in tabs')).getByRole('button', {name: 'Failed jobs'}));
    expect(onActivate).toHaveBeenCalledWith('a');
    expect(onOpen).not.toHaveBeenCalled();
    await menuClosed();
  });

  it('filters both groups by a case-insensitive substring', async () => {
    const {user} = await openMenu();
    await user.type(screen.getByRole('textbox', {name: 'Find a view'}), 'WEEK');
    expect(entries('Not open')).toEqual(['This week', 'Weekly report']);
    expect(screen.queryByRole('list', {name: 'Open in tabs'})).not.toBeInTheDocument();

    await user.clear(screen.getByRole('textbox', {name: 'Find a view'}));
    await user.type(screen.getByRole('textbox', {name: 'Find a view'}), 'jobs');
    expect(screen.queryByRole('list', {name: 'Not open'})).not.toBeInTheDocument();
    expect(entries('Open in tabs')).toEqual(['Failed jobs']);
  });

  it('shows the no-match label when the search finds nothing', async () => {
    const {user} = await openMenu();
    expect(screen.queryByText('No views found')).not.toBeInTheDocument();
    await user.type(screen.getByRole('textbox', {name: 'Find a view'}), 'zzz');
    expect(screen.getByText('No views found')).toBeInTheDocument();
    expect(screen.queryAllByRole('list')).toHaveLength(0);
  });

  it('lists drafts under Open in tabs', async () => {
    const {user, onActivate} = await openMenu();
    await user.type(screen.getByRole('textbox', {name: 'Find a view'}), 'untitled');
    expect(entries('Open in tabs')).toEqual(['Untitled view']);
    await user.click(screen.getByRole('button', {name: 'Untitled view'}));
    expect(onActivate).toHaveBeenCalledWith('draft');
  });

  // A render with the same props takes the React Compiler's cached path, which a first render
  // never reaches.
  it('renders the same open menu again when nothing changed', async () => {
    const {rerender, callbacks} = await openMenu();
    rerender(<SavedViewsMenu views={VIEWS} tabs={TABS} {...callbacks} />);
    rerender(<SavedViewsMenu views={VIEWS} tabs={TABS} {...callbacks} />);
    expect(entries('Not open')).toEqual(['This week', 'Archived orders', 'Weekly report']);
  });

  it('retitles the groups when the labels change, and keeps their entries', async () => {
    const user = userEvent.setup();
    const callbacks = {onActivate: vi.fn(), onOpen: vi.fn()};
    const menu = <SavedViewsMenu views={VIEWS} tabs={TABS} {...callbacks} />;
    const {rerender} = render(<DataTableLabelsProvider labels={{}}>{menu}</DataTableLabelsProvider>);
    await user.click(screen.getByRole('button', {name: 'Saved views'}));
    rerender(<DataTableLabelsProvider labels={{viewsNotOpen: 'Non ouvertes'}}>{menu}</DataTableLabelsProvider>);
    expect(entries('Non ouvertes')).toEqual(['This week', 'Archived orders', 'Weekly report']);
    await user.click(within(group('Non ouvertes')).getByRole('button', {name: 'Archived orders'}));
    expect(callbacks.onOpen).toHaveBeenCalledWith(VIEWS[2]);
  });
});
