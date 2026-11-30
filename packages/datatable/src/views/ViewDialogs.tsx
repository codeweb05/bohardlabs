import type {ReactNode} from 'react';
import {useState} from 'react';

import {ConfirmSlot} from '../config/ConfigContext';
import {ConfirmDialogFrame} from '../ConfirmDialog';
import {useLabels} from '../i18n';
import type {DeviceTab} from './deviceRecord';

interface ViewDialogsOptions {
  /** Close the tab. Called at once for a named tab, after Discard for a draft, after a delete. */
  readonly onClose: (id: string) => void;
  /** Start renaming the tab: the close dialog's "Name it". */
  readonly onRename: (id: string) => void;
  /** Remove the view from the store. The tab stays, and the dialog says so, if it rejects. */
  readonly onRemove: (id: string) => Promise<void>;
}

interface ViewDialogs {
  /** Close a tab, asking first when it is a draft whose state would be lost. */
  readonly requestClose: (tab: DeviceTab) => void;
  /** Delete a stored view, asking first. */
  readonly requestDelete: (tab: DeviceTab) => void;
  /** The dialog, when one is open. Render it anywhere; it portals. */
  readonly dialogs: ReactNode;
}

interface DialogRequest {
  readonly kind: 'close' | 'delete';
  readonly tab: DeviceTab;
}

/**
 * The two confirmations around closing and deleting views. A named tab closes with no prompt,
 * since its view stays saved; a draft asks, with Cancel, Name it and Discard; Delete asks, then
 * waits for the store before the tab goes.
 */
export function useViewDialogs({onClose, onRename, onRemove}: Readonly<ViewDialogsOptions>): ViewDialogs {
  const labels = useLabels();
  // The request outlives `open`, so the dialog keeps its text through the exit transition.
  const [request, setRequest] = useState<DialogRequest | null>(null);
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  // "Name it" waits for the dialog to leave: its focus restore would take focus from the name field.
  const [renameAfter, setRenameAfter] = useState<string | null>(null);

  const ask = (kind: DialogRequest['kind'], tab: DeviceTab) => {
    setRequest({kind, tab});
    setFailed(false);
    setOpen(true);
  };
  const dismiss = () => setOpen(false);

  const requestClose = (tab: DeviceTab) => {
    if (tab.stored) onClose(tab.id);
    else ask('close', tab);
  };
  const requestDelete = (tab: DeviceTab) => ask('delete', tab);

  const remove = async (id: string) => {
    try {
      await onRemove(id);
    } catch {
      setFailed(true);
      return;
    }
    dismiss();
    onClose(id);
  };

  let dialogs: ReactNode = null;
  if (request?.kind === 'close') {
    const {id} = request.tab;
    // Built in, not the slot: the slot's shape has two buttons, and this dialog needs three.
    dialogs = (
      <ConfirmDialogFrame
        open={open}
        onClose={dismiss}
        onConfirm={() => {
          dismiss();
          onClose(id);
        }}
        title={labels.closeUnnamedTitle(request.tab.name ?? labels.untitledView)}
        message={labels.closeUnnamedBody}
        confirmLabel={labels.discard}
        confirmColor="error"
        secondaryAction={{
          label: labels.nameIt,
          onClick: () => {
            setRenameAfter(id);
            dismiss();
          },
        }}
        onExited={() => {
          if (renameAfter !== null) onRename(renameAfter);
          setRenameAfter(null);
        }}
      />
    );
  } else if (request?.kind === 'delete') {
    const {id} = request.tab;
    // Through `slots.confirmDialog`, so it is the app's own dialog when it passed one.
    dialogs = (
      <ConfirmSlot
        open={open}
        onClose={dismiss}
        onConfirm={() => remove(id)}
        title={labels.deleteViewTitle(request.tab.name ?? labels.untitledView)}
        message={failed ? labels.deleteViewFailed : labels.deleteViewBody}
        confirmLabel={labels.deleteView}
        confirmColor="error"
      />
    );
  }

  return {requestClose, requestDelete, dialogs};
}
