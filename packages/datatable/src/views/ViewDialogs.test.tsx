/**
 * Closing and deleting: a named tab closes at once, a draft asks first because its state would be
 * lost, and Delete always asks, then removes the view from the store before the tab goes.
 */
import {within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import {DataTableConfigProvider} from '../config/ConfigContext';
import {render, screen, waitFor} from '../test/test-utils';
import type {DataTableConfirmProps, SavedViewState} from '../types';
import type {DeviceTab} from './deviceRecord';
import {useViewDialogs} from './ViewDialogs';

const STATE: SavedViewState = {version: 1, sorting: [], columnFilters: [], globalFilter: '', pageSize: 25};
const NAMED: DeviceTab = {id: 'a', name: 'Failed jobs', stored: true, state: STATE};
const DRAFT: DeviceTab = {id: 'draft', name: null, stored: false, state: STATE};

interface HarnessProps {
  readonly tab: DeviceTab;
  readonly onClose: (id: string) => void;
  readonly onRename: (id: string) => void;
  readonly onRemove: (id: string) => Promise<void>;
}

/** Two plain buttons stand in for the tab menu's Close tab and Delete view. */
function Harness({tab, ...options}: Readonly<HarnessProps>) {
  const {requestClose, requestDelete, dialogs} = useViewDialogs(options);
  return (
    <>
      <button type="button" onClick={() => requestClose(tab)}>
        request close
      </button>
      <button type="button" onClick={() => requestDelete(tab)}>
        request delete
      </button>
      {dialogs}
    </>
  );
}

function renderHarness(tab: DeviceTab, onRemove = vi.fn<(id: string) => Promise<void>>().mockResolvedValue()) {
  const callbacks = {onClose: vi.fn(), onRename: vi.fn(), onRemove};
  render(<Harness tab={tab} {...callbacks} />);
  return {user: userEvent.setup(), ...callbacks};
}

/** Stands in for the host app's own dialog, passed through `slots.confirmDialog`. */
function AppConfirmDialog({open, onConfirm, title, confirmLabel}: Readonly<DataTableConfirmProps>) {
  if (!open) return null;
  return (
    <div role="dialog" aria-label={`App says: ${title}`}>
      <button
        type="button"
        onClick={() => {
          void onConfirm();
        }}
      >
        {confirmLabel}
      </button>
    </div>
  );
}

const dialogGone = async () => waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

describe('useViewDialogs', () => {
  it('closes a named tab with no prompt', async () => {
    const {user, onClose} = renderHarness(NAMED);
    await user.click(screen.getByRole('button', {name: 'request close'}));
    expect(onClose).toHaveBeenCalledWith('a');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('asks before closing a draft, with Cancel, Name it and Discard', async () => {
    const {user, onClose} = renderHarness(DRAFT);
    await user.click(screen.getByRole('button', {name: 'request close'}));
    const dialog = await screen.findByRole('dialog', {name: 'Close and discard "Untitled view"?'});
    expect(dialog).toHaveTextContent('This view was never named, so its filters and layout will be lost.');
    expect(screen.getByRole('button', {name: 'Cancel'})).toBeInTheDocument();
    expect(screen.getByRole('button', {name: 'Name it'})).toBeInTheDocument();
    expect(screen.getByRole('button', {name: 'Discard'})).toBeInTheDocument();

    await user.click(screen.getByRole('button', {name: 'Cancel'}));
    await dialogGone();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('Name it starts rename and closes nothing', async () => {
    const {user, onClose, onRename} = renderHarness(DRAFT);
    await user.click(screen.getByRole('button', {name: 'request close'}));
    await user.click(await screen.findByRole('button', {name: 'Name it'}));
    // Not before the dialog has gone, or its focus restore would pull focus off the name field.
    expect(onRename).not.toHaveBeenCalled();
    await dialogGone();
    await waitFor(() => expect(onRename).toHaveBeenCalledWith('draft'));
    expect(onClose).not.toHaveBeenCalled();
  });

  it('Discard closes the draft', async () => {
    const {user, onClose} = renderHarness(DRAFT);
    await user.click(screen.getByRole('button', {name: 'request close'}));
    await user.click(await screen.findByRole('button', {name: 'Discard'}));
    expect(onClose).toHaveBeenCalledWith('draft');
    await dialogGone();
  });

  it('asks before deleting, then removes from the store and closes the tab', async () => {
    const {user, onClose, onRemove} = renderHarness(NAMED);
    await user.click(screen.getByRole('button', {name: 'request delete'}));
    const dialog = await screen.findByRole('dialog', {name: 'Delete "Failed jobs"?'});
    expect(dialog).toHaveTextContent('The view is removed for good, on every device.');
    expect(onRemove).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', {name: 'Delete view'}));
    expect(onRemove).toHaveBeenCalledWith('a');
    await waitFor(() => expect(onClose).toHaveBeenCalledWith('a'));
    await dialogGone();
  });

  it('calls a stored view with no name by the untitled label when it asks to delete it', async () => {
    // The device record is read back from storage, which does not promise a stored tab a name.
    const {user} = renderHarness({...NAMED, name: null});
    await user.click(screen.getByRole('button', {name: 'request delete'}));
    expect(await screen.findByRole('dialog', {name: 'Delete "Untitled view"?'})).toBeInTheDocument();
  });

  it('keeps the tab when remove rejects, and shows the failure', async () => {
    const onRemove = vi.fn<(id: string) => Promise<void>>().mockRejectedValue(new Error('offline'));
    const {user, onClose} = renderHarness(NAMED, onRemove);
    await user.click(screen.getByRole('button', {name: 'request delete'}));
    await user.click(await screen.findByRole('button', {name: 'Delete view'}));

    const dialog = screen.getByRole('dialog');
    await waitFor(() => expect(dialog).toHaveTextContent('Could not delete the view. Try again.'));
    expect(onClose).not.toHaveBeenCalled();
    // The dialog stays, ready for another try.
    expect(screen.getByRole('button', {name: 'Delete view'})).toBeEnabled();
  });

  it("asks through the consumer's confirm dialog when one is passed in slots", async () => {
    const callbacks = {
      onClose: vi.fn(),
      onRename: vi.fn(),
      onRemove: vi.fn<(id: string) => Promise<void>>().mockResolvedValue(),
    };
    render(
      <DataTableConfigProvider slots={{confirmDialog: AppConfirmDialog}}>
        <Harness tab={NAMED} {...callbacks} />
      </DataTableConfigProvider>,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', {name: 'request delete'}));
    const dialog = await screen.findByRole('dialog', {name: 'App says: Delete "Failed jobs"?'});

    await user.click(within(dialog).getByRole('button', {name: 'Delete view'}));
    expect(callbacks.onRemove).toHaveBeenCalledWith('a');
    await waitFor(() => expect(callbacks.onClose).toHaveBeenCalledWith('a'));
  });
});
