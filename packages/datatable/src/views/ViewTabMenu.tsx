import {Divider, Menu, MenuItem} from '@mui/material';

import {useLabels} from '../i18n';
import type {DeviceTab} from './deviceRecord';

/** What a tab menu item asks the owner to do with the tab. */
export type ViewTabAction = 'duplicate' | 'setDefault' | 'unsetDefault' | 'reset' | 'close' | 'delete';

/** Where the menu opens: under `element`, or at the pointer when `position` is set (a right-click). */
export interface ViewTabMenuAnchor {
  readonly element: HTMLElement;
  readonly position: {readonly top: number; readonly left: number} | null;
}

interface ViewTabMenuProps {
  readonly open: boolean;
  readonly anchor: ViewTabMenuAnchor;
  readonly tab: DeviceTab;
  readonly isDefault: boolean;
  readonly isFirst: boolean;
  readonly isLast: boolean;
  readonly onRename: () => void;
  readonly onAction: (action: ViewTabAction) => void;
  readonly onMove: (by: -1 | 1) => void;
  readonly onClose: () => void;
  /** The exit transition finished. */
  readonly onExited: () => void;
}

/**
 * The menu for one tab. Set as default and Delete only make sense for a stored view, so a draft
 * does not get them. Focus is restored by the owner, because Rename hands it to the name field.
 */
export function ViewTabMenu({
  open,
  anchor,
  tab,
  isDefault,
  isFirst,
  isLast,
  onRename,
  onAction,
  onMove,
  onClose,
  onExited,
}: Readonly<ViewTabMenuProps>) {
  const labels = useLabels();
  return (
    <Menu
      open={open}
      onClose={onClose}
      anchorEl={anchor.element}
      anchorReference={anchor.position ? 'anchorPosition' : 'anchorEl'}
      anchorPosition={anchor.position ?? undefined}
      disableRestoreFocus
      slotProps={{transition: {onExited}}}
    >
      <MenuItem onClick={onRename}>{labels.renameView}</MenuItem>
      <MenuItem onClick={() => onAction('duplicate')}>{labels.duplicateView}</MenuItem>
      {tab.stored && !isDefault && <MenuItem onClick={() => onAction('setDefault')}>{labels.setDefaultView}</MenuItem>}
      {tab.stored && isDefault && (
        <MenuItem onClick={() => onAction('unsetDefault')}>{labels.unsetDefaultView}</MenuItem>
      )}
      <MenuItem onClick={() => onAction('reset')}>{labels.resetViewToDefaults}</MenuItem>
      <MenuItem disabled={isFirst} onClick={() => onMove(-1)}>
        {labels.moveTabLeft}
      </MenuItem>
      <MenuItem disabled={isLast} onClick={() => onMove(1)}>
        {labels.moveTabRight}
      </MenuItem>
      <Divider />
      <MenuItem onClick={() => onAction('close')}>{labels.closeTab}</MenuItem>
      {tab.stored && (
        <MenuItem onClick={() => onAction('delete')} sx={{color: 'error.main'}}>
          {labels.deleteView}
        </MenuItem>
      )}
    </Menu>
  );
}
