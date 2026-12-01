import CloseIcon from '@mui/icons-material/Close';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import KeyboardArrowUpIcon from '@mui/icons-material/KeyboardArrowUp';
import {Box, Drawer, IconButton, LinearProgress, Typography} from '@mui/material';
import type {Table} from '@tanstack/react-table';
import type {KeyboardEvent, ReactNode} from 'react';
import {useId, useState} from 'react';

import type {DataTableFeatures} from '../core/features';
import {focusOnMount} from '../focusOnMount';
import {useLabels} from '../i18n';
import {cardColumns} from '../mobile/CardItem';
import type {RowData} from '../types';
import {isStepKey} from './rowDetailMath';
import type {RowDetailState} from './useRowDetail';

export interface RowDetailPanelProps<TData extends RowData> {
  readonly table: Table<DataTableFeatures, TData>;
  readonly detail: RowDetailState<TData>;
  readonly position: 'right' | 'bottom';
  /** On a phone the panel takes the whole screen, whatever `position` says. */
  readonly fullScreen: boolean;
  readonly renderRowDetail: (row: TData) => ReactNode;
  /** The heading. Defaults to the row's value in the card's title column. */
  readonly renderTitle?: (row: TData) => ReactNode;
  /** The panel has finished sliding out. */
  readonly onExited?: () => void;
}

/** The row's value in the column a card uses as its title, when it is text to show. */
function primaryValue<TData extends RowData>(table: Table<DataTableFeatures, TData>, row: TData): string | null {
  const value = cardColumns(table)[0]?.accessorFn?.(row, 0);
  return typeof value === 'string' || typeof value === 'number' ? String(value) : null;
}

function paperSize(position: 'right' | 'bottom', fullScreen: boolean) {
  if (fullScreen) return {width: '100%', height: '100%'};
  return position === 'right' ? {width: 480, maxWidth: '100%'} : {height: '50vh'};
}

/**
 * The open row beside the table. A temporary drawer, so focus is trapped inside and Escape
 * closes it, over an invisible backdrop so the table stays in view.
 */
export function RowDetailPanel<TData extends RowData>({
  table,
  detail,
  position,
  fullScreen,
  renderRowDetail,
  renderTitle,
  onExited,
}: Readonly<RowDetailPanelProps<TData>>) {
  const labels = useLabels();
  const titleId = useId();
  const {current} = detail;

  // While the drawer slides out, it keeps showing the row it had rather than an empty sheet.
  const [held, setHeld] = useState<{readonly row: TData} | null>(null);
  if (current && current.row !== held?.row) setHeld({row: current.row});
  const shown = current ?? held;

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    // A control that used the key (a select opening on ArrowDown) keeps it, and so does a menu
    // or dialog opened from the panel, whose keys reach here through the portal.
    if (event.defaultPrevented || !event.nativeEvent.composedPath().includes(event.currentTarget)) return;
    const direction = isStepKey(event);
    if (!direction) return;
    // The arrows would scroll the panel as well.
    event.preventDefault();
    detail.step(direction);
  };

  return (
    <Drawer
      variant="temporary"
      anchor={position}
      open={current !== null}
      onClose={detail.close}
      // The table puts focus back on the open row itself, which may not be what had it before.
      disableRestoreFocus
      // A modal panel sits at the modal layer, as a dialog does. At the drawer layer, where MUI puts a
      // temporary drawer, an app's fixed bar (`zIndex.drawer + 1`, MUI's own clipped-drawer recipe)
      // covers the panel's heading and its step and close buttons.
      sx={{zIndex: (theme) => theme.zIndex.modal}}
      slotProps={{
        backdrop: {invisible: true},
        transition: {onExited},
        paper: {
          role: 'dialog',
          'aria-modal': true,
          // Named by its heading, so a screen reader announces the row it opened on.
          'aria-labelledby': titleId,
          onKeyDown,
          sx: {...paperSize(position, fullScreen), display: 'flex', flexDirection: 'column'},
        },
      }}
    >
      {shown && (
        <>
          <Box
            sx={{display: 'flex', alignItems: 'center', gap: 1, px: 2, py: 1, borderBottom: 1, borderColor: 'divider'}}
          >
            <Typography
              id={titleId}
              component="h2"
              variant="h6"
              noWrap
              tabIndex={-1}
              ref={focusOnMount}
              sx={{flex: 1, minWidth: 0, outline: 'none'}}
            >
              {renderTitle?.(shown.row) ?? primaryValue(table, shown.row) ?? labels.rowDetail}
            </Typography>
            <Typography variant="body2" aria-live="polite" sx={{color: 'text.secondary', whiteSpace: 'nowrap'}}>
              {labels.rowDetailIndex(current?.index ?? null, detail.total)}
            </Typography>
            <IconButton
              aria-label={labels.previousRow}
              disabled={!detail.canPrevious}
              onClick={() => detail.step('previous')}
            >
              <KeyboardArrowUpIcon />
            </IconButton>
            <IconButton aria-label={labels.nextRow} disabled={!detail.canNext} onClick={() => detail.step('next')}>
              <KeyboardArrowDownIcon />
            </IconButton>
            <IconButton aria-label={labels.closeRowDetail} onClick={detail.close}>
              <CloseIcon />
            </IconButton>
          </Box>
          {detail.pending && <LinearProgress aria-label={labels.loading} />}
          <Box sx={{flex: 1, overflow: 'auto', p: 2}}>{renderRowDetail(shown.row)}</Box>
        </>
      )}
    </Drawer>
  );
}
