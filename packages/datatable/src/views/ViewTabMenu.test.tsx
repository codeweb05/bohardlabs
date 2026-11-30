/**
 * The tab menu: three ways to open it (right-click, a long press, the menu button for keyboard
 * users), the items a view and a draft get, and reordering by drag or by Move left / right.
 */
import {act, fireEvent} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type {ComponentProps} from 'react';
import {afterEach, describe, expect, it, vi} from 'vitest';

import {render, screen, waitFor} from '../test/test-utils';
import type {SavedViewState} from '../types';
import type {DeviceTab} from './deviceRecord';
import {ViewTabMenu} from './ViewTabMenu';
import {ViewTabs} from './ViewTabs';

const STATE: SavedViewState = {version: 1, sorting: [], columnFilters: [], globalFilter: '', pageSize: 25};

const TABS: DeviceTab[] = [
  {id: 'a', name: 'Failed jobs', stored: true, state: STATE},
  {id: 'b', name: 'This week', stored: true, state: STATE},
  {id: 'draft', name: null, stored: false, state: STATE},
];

function renderTabs(props: Partial<ComponentProps<typeof ViewTabs>> = {}) {
  const callbacks = {
    onActivate: vi.fn(),
    onNew: vi.fn(),
    onRename: vi.fn(),
    onEditingChange: vi.fn(),
    onRetry: vi.fn(),
    onMenuAction: vi.fn(),
    onMove: vi.fn(),
  };
  const view = render(
    <ViewTabs tabs={TABS} activeId="a" defaultId={null} status="saved" editingId={null} {...callbacks} {...props} />,
  );
  return {...view, ...callbacks, callbacks};
}

const itemNames = () => screen.getAllByRole('menuitem').map((item) => item.textContent);

/** MUI keeps a menu mounted through its exit transition. */
const menuClosed = async () => waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());

afterEach(() => {
  vi.useRealTimers();
});

describe('ViewTabMenu', () => {
  it('opens on right-click, for the tab that was clicked', () => {
    const {onMenuAction} = renderTabs();
    fireEvent.contextMenu(screen.getByRole('tab', {name: 'This week'}));
    fireEvent.click(screen.getByRole('menuitem', {name: 'Duplicate'}));
    expect(onMenuAction).toHaveBeenCalledWith(TABS[1], 'duplicate');
  });

  it('opens on a 500 ms long press, and not on a shorter one', () => {
    vi.useFakeTimers();
    renderTabs();
    const tab = screen.getByRole('tab', {name: 'This week'});

    fireEvent.pointerDown(tab, {pointerType: 'touch'});
    act(() => {
      vi.advanceTimersByTime(300);
    });
    fireEvent.pointerUp(tab);
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    fireEvent.pointerDown(tab, {pointerType: 'touch'});
    act(() => {
      vi.advanceTimersByTime(499);
    });
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.getByRole('menu')).toBeInTheDocument();
  });

  it("opens from the tab's menu button, for the tab in front", async () => {
    const user = userEvent.setup();
    const {onMenuAction} = renderTabs({activeId: 'b'});
    await user.click(screen.getByRole('button', {name: 'View options'}));
    await user.click(screen.getByRole('menuitem', {name: 'Close tab'}));
    expect(onMenuAction).toHaveBeenCalledWith(TABS[1], 'close');
    await menuClosed();
  });

  it('lists Rename, Duplicate, Set as default, Reset to column defaults, Move left, Move right, Close tab, Delete view', async () => {
    const user = userEvent.setup();
    const {onEditingChange, onMenuAction} = renderTabs();
    fireEvent.contextMenu(screen.getByRole('tab', {name: 'This week'}));
    expect(itemNames()).toEqual([
      'Rename',
      'Duplicate',
      'Set as default',
      'Reset to column defaults',
      'Move left',
      'Move right',
      'Close tab',
      'Delete view',
    ]);

    await user.click(screen.getByRole('menuitem', {name: 'Rename'}));
    expect(onEditingChange).toHaveBeenCalledWith('b');
    await menuClosed();

    fireEvent.contextMenu(screen.getByRole('tab', {name: 'This week'}));
    await user.click(screen.getByRole('menuitem', {name: 'Set as default'}));
    await menuClosed();
    fireEvent.contextMenu(screen.getByRole('tab', {name: 'This week'}));
    await user.click(screen.getByRole('menuitem', {name: 'Reset to column defaults'}));
    await menuClosed();
    fireEvent.contextMenu(screen.getByRole('tab', {name: 'This week'}));
    await user.click(screen.getByRole('menuitem', {name: 'Delete view'}));
    expect(onMenuAction.mock.calls).toEqual([
      [TABS[1], 'setDefault'],
      [TABS[1], 'reset'],
      [TABS[1], 'delete'],
    ]);
  });

  it('hides Delete and Set as default on a draft', () => {
    renderTabs();
    fireEvent.contextMenu(screen.getByRole('tab', {name: 'Untitled view'}));
    expect(itemNames()).toEqual([
      'Rename',
      'Duplicate',
      'Reset to column defaults',
      'Move left',
      'Move right',
      'Close tab',
    ]);
  });

  it('shows Unset default on the default view', async () => {
    const user = userEvent.setup();
    const {onMenuAction} = renderTabs({defaultId: 'a'});
    fireEvent.contextMenu(screen.getByRole('tab', {name: /^Failed jobs/}));
    expect(screen.queryByRole('menuitem', {name: 'Set as default'})).not.toBeInTheDocument();
    await user.click(screen.getByRole('menuitem', {name: 'Unset default'}));
    expect(onMenuAction).toHaveBeenCalledWith(TABS[0], 'unsetDefault');
  });

  it('reorders by drag, by the offset from the dragged tab to the one it is dropped on', () => {
    const {onMove} = renderTabs();
    const first = screen.getByRole('tab', {name: 'Failed jobs'});
    const last = screen.getByRole('tab', {name: 'Untitled view'});

    fireEvent.dragStart(first);
    fireEvent.dragOver(last);
    fireEvent.drop(last);
    expect(onMove).toHaveBeenLastCalledWith('a', 2);

    fireEvent.dragStart(last);
    fireEvent.dragOver(first);
    fireEvent.drop(first);
    expect(onMove).toHaveBeenLastCalledWith('draft', -2);

    // Dropped back on itself, nothing moves.
    fireEvent.dragStart(first);
    fireEvent.drop(first);
    expect(onMove).toHaveBeenCalledTimes(2);
    expect(first).toHaveAttribute('draggable', 'true');
  });

  it('moves a tab left from its menu', async () => {
    const user = userEvent.setup();
    const {onMove} = renderTabs();
    fireEvent.contextMenu(screen.getByRole('tab', {name: 'This week'}));
    await user.click(screen.getByRole('menuitem', {name: 'Move left'}));
    expect(onMove).toHaveBeenCalledWith('b', -1);
    await menuClosed();
  });

  it('closes on Escape without acting', async () => {
    const user = userEvent.setup();
    const {onMenuAction, onMove} = renderTabs();
    fireEvent.contextMenu(screen.getByRole('tab', {name: 'This week'}));
    await user.keyboard('{Escape}');
    await menuClosed();
    expect(onMenuAction).not.toHaveBeenCalled();
    expect(onMove).not.toHaveBeenCalled();
  });

  it('opens no menu on a long press with a button other than the main one', () => {
    vi.useFakeTimers();
    renderTabs();
    fireEvent.pointerDown(screen.getByRole('tab', {name: 'This week'}), {pointerType: 'pen', button: 2});
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('opens no menu when a mouse is held down, which right-click already covers', () => {
    vi.useFakeTimers();
    renderTabs();
    fireEvent.pointerDown(screen.getByRole('tab', {name: 'This week'}), {pointerType: 'mouse'});
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  // A render with the same props takes the React Compiler's cached path, which a first render
  // never reaches.
  it('renders the same open menu again when nothing changed', () => {
    const {rerender, callbacks} = renderTabs();
    fireEvent.contextMenu(screen.getByRole('tab', {name: 'This week'}));
    const props = {tabs: TABS, activeId: 'a', defaultId: null, status: 'saved', editingId: null} as const;
    rerender(<ViewTabs {...props} {...callbacks} />);
    rerender(<ViewTabs {...props} {...callbacks} />);
    expect(screen.getByRole('menuitem', {name: 'Duplicate'})).toBeInTheDocument();
  });

  it('drops the menu when its tab closes while it is open', () => {
    const {rerender, callbacks} = renderTabs();
    fireEvent.contextMenu(screen.getByRole('tab', {name: 'This week'}));
    expect(screen.getByRole('menu')).toBeInTheDocument();
    const others = TABS.filter(({id}) => id !== 'b');
    rerender(<ViewTabs tabs={others} activeId="a" defaultId={null} status="saved" editingId={null} {...callbacks} />);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('renders the same menu again when nothing changed', () => {
    const anchor = {element: document.body, position: null};
    const props = {
      open: true,
      anchor,
      tab: TABS[1],
      isDefault: false,
      isFirst: false,
      isLast: false,
      onRename: vi.fn(),
      onAction: vi.fn(),
      onMove: vi.fn(),
      onClose: vi.fn(),
      onExited: vi.fn(),
    };
    const {rerender} = render(<ViewTabMenu {...props} />);
    rerender(<ViewTabMenu {...props} />);
    fireEvent.click(screen.getByRole('menuitem', {name: 'Delete view'}));
    expect(props.onAction).toHaveBeenCalledWith('delete');
  });

  it('disables Move left on the first tab and Move right on the last', async () => {
    const user = userEvent.setup();
    const {onMove} = renderTabs();
    fireEvent.contextMenu(screen.getByRole('tab', {name: 'Failed jobs'}));
    expect(screen.getByRole('menuitem', {name: 'Move left'})).toHaveAttribute('aria-disabled', 'true');
    await user.click(screen.getByRole('menuitem', {name: 'Move right'}));
    expect(onMove).toHaveBeenCalledWith('a', 1);
    await menuClosed();

    fireEvent.contextMenu(screen.getByRole('tab', {name: 'Untitled view'}));
    expect(screen.getByRole('menuitem', {name: 'Move right'})).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('menuitem', {name: 'Move left'})).not.toHaveAttribute('aria-disabled');
  });
});
