import AddIcon from '@mui/icons-material/Add';
import CheckIcon from '@mui/icons-material/Check';
import StarIcon from '@mui/icons-material/Star';
import {Box, Button, InputBase, Tab, Tabs, Typography} from '@mui/material';
import {useRef, useState} from 'react';

import {useLabels} from '../i18n';
import {ToolbarIconButton} from '../ToolbarIconButton';
import type {DeviceTab} from './deviceRecord';
import type {ViewSaveStatus} from './useSavedViews';

interface ViewTabsProps {
  /** The tabs open on this device, in order. */
  readonly tabs: readonly DeviceTab[];
  readonly activeId: string;
  /** The stored default view, whose tab shows a star. */
  readonly defaultId: string | null;
  /** The indicator for the tab in front; `null` on a draft. */
  readonly status: ViewSaveStatus | null;
  /** The tab being renamed. Controlled, so the close dialog's "Name it" can start a rename. */
  readonly editingId: string | null;
  readonly onEditingChange: (id: string | null) => void;
  readonly onActivate: (id: string) => void;
  readonly onNew: () => void;
  /** A rename was committed with a non-empty name. */
  readonly onRename: (id: string, name: string) => void;
  readonly onRetry: () => void;
}

/**
 * The strip of open views above the toolbar: Chrome-like tabs, then "+", then the save
 * indicator. A tab being renamed keeps its place in the tablist; the text field sits over it,
 * outside the tablist, because a tab cannot hold an interactive child.
 */
export function ViewTabs({
  tabs,
  activeId,
  defaultId,
  status,
  editingId,
  onEditingChange,
  onActivate,
  onNew,
  onRename,
  onRetry,
}: Readonly<ViewTabsProps>) {
  const labels = useLabels();
  const strip = useRef<HTMLDivElement>(null);
  const editing = tabs.find(({id}) => id === editingId);

  return (
    <Box sx={{display: 'flex', alignItems: 'flex-end', gap: 0.5, px: 1, pt: 0.5, bgcolor: 'action.hover'}}>
      <Box ref={strip} sx={{position: 'relative', minWidth: 0}}>
        <Tabs
          value={activeId}
          onChange={(_event, id: string) => onActivate(id)}
          variant="scrollable"
          scrollButtons="auto"
          aria-label={labels.viewsTabList}
          sx={{minHeight: 36, '& .MuiTabs-indicator': {display: 'none'}}}
        >
          {tabs.map((tab) => (
            <Tab
              key={tab.id}
              value={tab.id}
              data-view-id={tab.id}
              onDoubleClick={() => onEditingChange(tab.id)}
              label={<TabLabel tab={tab} isDefault={tab.id === defaultId} hidden={tab.id === editingId} />}
              sx={{
                minHeight: 36,
                py: 0.5,
                textTransform: 'none',
                borderTopLeftRadius: (theme) => theme.shape.borderRadius,
                borderTopRightRadius: (theme) => theme.shape.borderRadius,
                '&.Mui-selected': {bgcolor: 'background.paper', color: 'text.primary'},
              }}
            />
          ))}
        </Tabs>
        {editing && (
          <RenameField
            key={editing.id}
            tab={editing}
            strip={strip}
            onCommit={(name) => {
              if (name !== editing.name) onRename(editing.id, name);
              onEditingChange(null);
            }}
            onCancel={() => onEditingChange(null)}
          />
        )}
      </Box>
      <Box sx={{alignSelf: 'center'}}>
        <ToolbarIconButton label={labels.newView} onClick={onNew}>
          <AddIcon fontSize="small" />
        </ToolbarIconButton>
      </Box>
      <Box sx={{flex: 1}} />
      <Typography
        role="status"
        variant="caption"
        color="text.secondary"
        sx={{alignSelf: 'center', display: 'flex', alignItems: 'center', gap: 0.5}}
      >
        {status === 'saved' && (
          <>
            <CheckIcon fontSize="inherit" />
            {labels.viewSaved}
          </>
        )}
        {status === 'saving' && labels.viewSaving}
        {status === 'failed' && (
          <Button size="small" color="error" onClick={onRetry}>
            {labels.viewSaveFailed}
          </Button>
        )}
      </Typography>
    </Box>
  );
}

function TabLabel({tab, isDefault, hidden}: Readonly<{tab: DeviceTab; isDefault: boolean; hidden: boolean}>) {
  const labels = useLabels();
  return (
    <Box component="span" sx={{display: 'inline-flex', alignItems: 'center', gap: 0.5, opacity: hidden ? 0 : 1}}>
      {tab.name ?? (
        <Box component="span" sx={{fontStyle: 'italic'}}>
          {labels.untitledView}
        </Box>
      )}
      {/* After the name, so a screen reader hears the view first and the default second. */}
      {isDefault && <StarIcon fontSize="inherit" color="warning" titleAccess={labels.defaultView} />}
    </Box>
  );
}

interface RenameFieldProps {
  readonly tab: DeviceTab;
  readonly strip: React.RefObject<HTMLDivElement | null>;
  readonly onCommit: (name: string) => void;
  readonly onCancel: () => void;
}

/** Enter or blur commits, Escape cancels, an empty name is not taken and the field stays. */
function RenameField({tab, strip, onCommit, onCancel}: Readonly<RenameFieldProps>) {
  const labels = useLabels();
  const [value, setValue] = useState(tab.name ?? '');
  const commit = () => {
    const name = value.trim();
    if (name) onCommit(name);
  };

  // Lays the field over the tab it renames, wherever the strip has scrolled to.
  const place = (node: HTMLDivElement | null) => {
    const target = strip.current?.querySelector<HTMLElement>(`[data-view-id="${CSS.escape(tab.id)}"]`);
    if (!node || !strip.current || !target) return;
    const outer = strip.current.getBoundingClientRect();
    const inner = target.getBoundingClientRect();
    node.style.left = `${inner.left - outer.left}px`;
    node.style.top = `${inner.top - outer.top}px`;
    node.style.width = `${inner.width}px`;
    node.style.height = `${inner.height}px`;
  };

  return (
    <InputBase
      ref={place}
      inputRef={(input: HTMLInputElement | null) => {
        input?.focus();
        input?.select();
      }}
      value={value}
      onChange={(event) => setValue(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') commit();
        if (event.key === 'Escape') onCancel();
      }}
      slotProps={{input: {'aria-label': labels.viewName}}}
      sx={{position: 'absolute', px: 1, typography: 'body2', bgcolor: 'background.paper', zIndex: 1}}
    />
  );
}
