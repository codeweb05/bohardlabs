/**
 * The tab strip: one tab per open view, a draft shown as untitled, rename in place, the save
 * indicator, and every string read from `labels` so a consumer can translate it.
 */
import {within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type {ComponentProps} from 'react';
import {afterEach, describe, expect, it, vi} from 'vitest';

import {DataTableLabelsProvider} from '../i18n';
import {render, screen} from '../test/test-utils';
import type {SavedViewState} from '../types';
import type {DeviceTab} from './deviceRecord';
import {ViewTabs} from './ViewTabs';

const STATE: SavedViewState = {version: 1, sorting: [], columnFilters: [], globalFilter: '', pageSize: 25};

const TABS: DeviceTab[] = [
  {id: 'a', name: 'Failed jobs', stored: true, state: STATE},
  {id: 'b', name: 'This week', stored: true, state: STATE},
  {id: 'draft', name: null, stored: false, state: STATE},
];

afterEach(() => {
  vi.unstubAllGlobals();
});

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

describe('ViewTabs', () => {
  it('renders a tablist with one tab per open view and the active one selected', async () => {
    const user = userEvent.setup();
    const {onActivate} = renderTabs({defaultId: 'b'});
    expect(screen.getAllByRole('tab')).toHaveLength(3);
    expect(screen.getByRole('tablist', {name: 'View tabs'})).toBeInTheDocument();
    expect(screen.getByRole('tab', {name: 'Untitled view'})).toBeInTheDocument();
    expect(screen.getByRole('tab', {name: 'Failed jobs'})).toHaveAttribute('aria-selected', 'true');
    // The name comes first, then the star.
    const defaultTab = screen.getByRole('tab', {name: /^This week/});
    expect(within(defaultTab).getByRole('img', {name: 'Default view'})).toBeInTheDocument();
    expect(screen.getByRole('tab', {name: 'Failed jobs'})).toHaveAccessibleName('Failed jobs');

    await user.click(screen.getByRole('tab', {name: /This week/}));
    expect(onActivate).toHaveBeenCalledWith('b');
  });

  it('opens an untitled draft from the plus button', async () => {
    const user = userEvent.setup();
    const {onNew} = renderTabs();
    await user.click(screen.getByRole('button', {name: 'New view'}));
    expect(onNew).toHaveBeenCalledTimes(1);
  });

  it('renames on double-click; Enter commits, Escape cancels, an empty name stays in edit', async () => {
    const user = userEvent.setup();
    const {onEditingChange, onRename, rerender} = renderTabs();
    await user.dblClick(screen.getByRole('tab', {name: 'Failed jobs'}));
    expect(onEditingChange).toHaveBeenCalledWith('a');

    const callbacks = {
      onActivate: vi.fn(),
      onNew: vi.fn(),
      onRetry: vi.fn(),
      onRename,
      onEditingChange,
      onMenuAction: vi.fn(),
      onMove: vi.fn(),
    };
    rerender(<ViewTabs tabs={TABS} activeId="a" defaultId={null} status="saved" editingId="a" {...callbacks} />);
    const field = screen.getByRole('textbox', {name: 'View name'});
    expect(field).toHaveFocus();
    expect(field).toHaveValue('Failed jobs');

    await user.clear(field);
    await user.keyboard('{Enter}');
    expect(onRename).not.toHaveBeenCalled();
    expect(onEditingChange).not.toHaveBeenCalledWith(null);

    await user.type(field, '  Broken jobs ');
    await user.keyboard('{Enter}');
    expect(onRename).toHaveBeenCalledWith('a', 'Broken jobs');
    expect(onEditingChange).toHaveBeenLastCalledWith(null);

    onRename.mockClear();
    await user.type(field, 'x');
    await user.keyboard('{Escape}');
    expect(onRename).not.toHaveBeenCalled();
    expect(onEditingChange).toHaveBeenLastCalledWith(null);
  });

  it('shows the saved, saving and failed status, and retry is a button', async () => {
    const user = userEvent.setup();
    const {rerender, onRetry} = renderTabs();
    expect(screen.getByRole('status')).toHaveTextContent('Saved');

    const callbacks = {
      onActivate: vi.fn(),
      onNew: vi.fn(),
      onRename: vi.fn(),
      onEditingChange: vi.fn(),
      onRetry,
      onMenuAction: vi.fn(),
      onMove: vi.fn(),
    };
    rerender(<ViewTabs tabs={TABS} activeId="a" defaultId={null} status="saving" editingId={null} {...callbacks} />);
    expect(screen.getByRole('status')).toHaveTextContent('Saving…');

    rerender(<ViewTabs tabs={TABS} activeId="a" defaultId={null} status="failed" editingId={null} {...callbacks} />);
    await user.click(screen.getByRole('button', {name: 'Not saved, retry'}));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('names a draft from an empty field, not from the untitled label', async () => {
    const user = userEvent.setup();
    const {onRename} = renderTabs({editingId: 'draft'});
    const field = screen.getByRole('textbox', {name: 'View name'});
    expect(field).toHaveValue('');
    await user.type(field, 'Failed jobs{Enter}');
    expect(onRename).toHaveBeenCalledWith('draft', 'Failed jobs');
  });

  it('does not report a rename that kept the name', async () => {
    const user = userEvent.setup();
    const {onRename, onEditingChange} = renderTabs({editingId: 'a'});
    await user.click(screen.getByRole('textbox', {name: 'View name'}));
    await user.keyboard('{Enter}');
    expect(onRename).not.toHaveBeenCalled();
    expect(onEditingChange).toHaveBeenLastCalledWith(null);
  });

  // The React Compiler caches the strip between renders; a render with the same props takes the
  // cached path, which a first render never reaches.
  it('renders the same strip again when nothing changed, with a field open', () => {
    const {rerender, callbacks} = renderTabs({editingId: 'a'});
    const props = {tabs: TABS, activeId: 'a', defaultId: null, status: 'saved', editingId: 'a'} as const;
    rerender(<ViewTabs {...props} {...callbacks} />);
    rerender(<ViewTabs {...props} {...callbacks} />);
    expect(screen.getByRole('textbox', {name: 'View name'})).toHaveValue('Failed jobs');
  });

  it('keeps the name being typed when the labels change', async () => {
    const user = userEvent.setup();
    const callbacks = {
      onActivate: vi.fn(),
      onNew: vi.fn(),
      onRename: vi.fn(),
      onEditingChange: vi.fn(),
      onRetry: vi.fn(),
      onMenuAction: vi.fn(),
      onMove: vi.fn(),
    };
    const strip = <ViewTabs tabs={TABS} activeId="a" defaultId={null} status="saved" editingId="a" {...callbacks} />;
    const {rerender} = render(<DataTableLabelsProvider labels={{}}>{strip}</DataTableLabelsProvider>);
    await user.type(screen.getByRole('textbox', {name: 'View name'}), ' 2');
    rerender(<DataTableLabelsProvider labels={{viewName: 'Nom de la vue'}}>{strip}</DataTableLabelsProvider>);
    // A label the field does not show changes too, and the field keeps everything it had.
    rerender(
      <DataTableLabelsProvider labels={{viewName: 'Nom de la vue', viewsNotOpen: 'Non ouvertes'}}>
        {strip}
      </DataTableLabelsProvider>,
    );
    const field = screen.getByRole('textbox', {name: 'Nom de la vue'});
    expect(field).toHaveValue('Failed jobs 2');
    await user.keyboard('{Enter}');
    expect(callbacks.onRename).toHaveBeenCalledWith('a', 'Failed jobs 2');
  });

  it('closes the tab in front from its close mark, without activating anything', async () => {
    const user = userEvent.setup();
    const {onMenuAction, onActivate} = renderTabs({activeId: 'b'});
    // A mouse shortcut only: hidden from assistive tech, since the menu's Close tab is the
    // keyboard path and a tab cannot hold a button.
    const mark = within(screen.getByRole('tab', {name: 'This week'})).getByTestId('CloseIcon');
    expect(mark).toHaveAttribute('aria-hidden', 'true');
    expect(within(screen.getByRole('tab', {name: 'Failed jobs'})).queryByTestId('CloseIcon')).not.toBeInTheDocument();

    await user.click(mark);
    expect(onMenuAction).toHaveBeenCalledWith(TABS[1], 'close');
    expect(onActivate).not.toHaveBeenCalled();
  });

  it('shows no status on a draft', () => {
    renderTabs({activeId: 'draft', status: null});
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('scrolls when the tabs overflow', () => {
    // MUI shows the scroll buttons when an IntersectionObserver reports the first or last tab
    // out of view. jsdom has none, so this one reports every tab as out of view.
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        readonly report: (entries: readonly {isIntersecting: boolean}[]) => void;
        readonly unobserve = vi.fn();
        readonly disconnect = vi.fn();
        constructor(report: (entries: readonly {isIntersecting: boolean}[]) => void) {
          this.report = report;
        }
        observe() {
          this.report([{isIntersecting: false}]);
        }
      },
    );
    renderTabs();
    expect(screen.getByRole('tablist')).toBeInTheDocument();
    // MUI renders the scroll buttons with no role and no tab stop, so their icons are the handle.
    expect(screen.getByTestId('KeyboardArrowLeftIcon')).toBeInTheDocument();
    expect(screen.getByTestId('KeyboardArrowRightIcon')).toBeInTheDocument();
  });

  it('every string comes from labels', () => {
    render(
      <DataTableLabelsProvider
        labels={{
          viewsTabList: 'Vues',
          untitledView: 'Vue sans titre',
          newView: 'Nouvelle vue',
          defaultView: 'Vue par défaut',
          viewSaved: 'Enregistré',
        }}
      >
        <ViewTabs
          tabs={TABS}
          activeId="a"
          defaultId="a"
          status="saved"
          editingId={null}
          onActivate={vi.fn()}
          onNew={vi.fn()}
          onRename={vi.fn()}
          onEditingChange={vi.fn()}
          onRetry={vi.fn()}
          onMenuAction={vi.fn()}
          onMove={vi.fn()}
        />
      </DataTableLabelsProvider>,
    );
    expect(screen.getByRole('tablist', {name: 'Vues'})).toBeInTheDocument();
    expect(screen.getByRole('tab', {name: 'Vue sans titre'})).toBeInTheDocument();
    expect(screen.getByRole('button', {name: 'Nouvelle vue'})).toBeInTheDocument();
    expect(screen.getByRole('img', {name: 'Vue par défaut'})).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Enregistré');
  });
});
