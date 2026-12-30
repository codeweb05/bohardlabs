import {Box, Divider, ListItemIcon, ListItemText, MenuItem} from '@mui/material';
import {useId} from 'react';

import {AnchoredMenu} from './AnchoredMenu';
import {isRowActionDisabled, rowActionDisabledReason} from './rowActions';
import {useRowDetailLink} from './rowDetail/RowDetailContext';
import type {RowAction, RowData} from './types';

interface RowActionsMenuProps<TData extends RowData> {
  readonly actions: readonly RowAction<TData>[];
  readonly row: TData;
  readonly rowId: string;
  readonly anchorEl: HTMLElement | null;
  readonly onClose: () => void;
}

export function RowActionsMenu<TData extends RowData>({
  actions,
  row,
  rowId,
  anchorEl,
  onClose,
}: Readonly<RowActionsMenuProps<TData>>) {
  const {open} = useRowDetailLink();
  const reasonId = useId();
  if (actions.length === 0) return null;

  const reasons = actions.map((action) => rowActionDisabledReason(row, action));

  return (
    <AnchoredMenu
      anchorEl={anchorEl}
      onClose={onClose}
      paperSx={{minWidth: 160, maxWidth: 280}}
      // A disabled item is skipped by the arrow keys, which would leave its reason out of a
      // keyboard user's reach.
      disabledItemsFocusable={reasons.some((reason) => reason !== undefined)}
    >
      {actions.map((action, index) => {
        const reason = reasons[index];
        const describedBy = reason === undefined ? undefined : `${reasonId}-${index}`;
        // The reason is text inside the item, so without a label of its own the item's name
        // would be the label and the reason run together.
        const labelledBy = reason === undefined ? undefined : `${reasonId}-${index}-label`;
        return (
          <Box key={action.id}>
            {action.divider && index > 0 && <Divider sx={{my: 0.5}} />}
            <MenuItem
              onClick={() => {
                onClose();
                // Fire and forget, on purpose: the menu closes immediately and an async
                // handler owns its own progress and error reporting. Awaiting here would
                // freeze the menu open with no indication of why, and the contract in
                // `RowAction.onClick` says so.
                void action.onClick(row, {openRowDetail: () => open?.(rowId)});
              }}
              disabled={isRowActionDisabled(row, action)}
              aria-labelledby={labelledBy}
              aria-describedby={describedBy}
              sx={(theme) => ({
                color: action.color ? `${action.color}.main` : undefined,
                // The reason is what the user came to read, so only the label and icon are dimmed.
                ...(describedBy && {
                  '&.Mui-disabled': {opacity: 1},
                  '&.Mui-disabled .MuiListItemIcon-root, &.Mui-disabled .MuiListItemText-primary': {
                    opacity: theme.palette.action.disabledOpacity,
                  },
                }),
              })}
            >
              {action.icon && (
                <ListItemIcon
                  sx={{
                    color: action.color ? `${action.color}.main` : undefined,
                    minWidth: 36,
                  }}
                >
                  {action.icon}
                </ListItemIcon>
              )}
              <ListItemText
                secondary={reason}
                slotProps={{primary: {id: labelledBy}, secondary: {id: describedBy, sx: {whiteSpace: 'normal'}}}}
              >
                {action.label}
              </ListItemText>
            </MenuItem>
          </Box>
        );
      })}
    </AnchoredMenu>
  );
}
