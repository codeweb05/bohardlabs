import AddIcon from '@mui/icons-material/Add';
import CheckIcon from '@mui/icons-material/Check';
import CloseIcon from '@mui/icons-material/Close';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import StarIcon from '@mui/icons-material/Star';
import {Box, Button, InputBase, Tab, Tabs, Typography} from '@mui/material';
import {type ReactNode, useEffect, useRef, useState} from 'react';

import {useLabels} from '../i18n';
import {ToolbarIconButton} from '../ToolbarIconButton';
import type {DeviceTab} from './deviceRecord';
import type {ViewSaveStatus} from './useSavedViews';
import {type ViewTabAction, ViewTabMenu, type ViewTabMenuAnchor} from './ViewTabMenu';

/** How long a press has to be held before it opens the tab menu, as on a touch screen. */
const LONG_PRESS_MS = 500;

interface OpenMenu {
  readonly id: string;
  readonly anchor: ViewTabMenuAnchor;
  readonly open: boolean;
}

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
  /** A tab menu item was picked for `tab`. */
  readonly onMenuAction: (tab: DeviceTab, action: ViewTabAction) => void;
  /** Move the tab `id` by `by` places, negative to the left. */
  readonly onMove: (id: string, by: number) => void;
  /** Rendered after the save indicator, at the far end of the strip: the saved views menu. */
  readonly end?: ReactNode;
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
  onMenuAction,
  onMove,
  end,
}: Readonly<ViewTabsProps>) {
  const labels = useLabels();
  const strip = useRef<HTMLDivElement>(null);
  const editing = tabs.find(({id}) => id === editingId);

  const [menu, setMenu] = useState<OpenMenu | null>(null);
  const menuTab = menu ? tabs.find(({id}) => id === menu.id) : undefined;
  const menuIndex = menuTab ? tabs.indexOf(menuTab) : -1;
  // Rename hands focus to the name field; every other way out returns it to where the menu opened.
  const restoreFocus = useRef(true);
  const press = useRef<ReturnType<typeof setTimeout>>(undefined);
  const dragged = useRef<string | null>(null);
  useEffect(() => () => clearTimeout(press.current), []);

  const openMenu = (id: string, anchor: ViewTabMenuAnchor) => setMenu({id, anchor, open: true});
  const closeMenu = (restore: boolean) => {
    restoreFocus.current = restore;
    setMenu((current) => current && {...current, open: false});
  };
  const cancelPress = () => clearTimeout(press.current);

  const drop = (targetId: string) => {
    const sourceId = dragged.current;
    dragged.current = null;
    const from = tabs.findIndex(({id}) => id === sourceId);
    const to = tabs.findIndex(({id}) => id === targetId);
    if (sourceId !== null && from >= 0 && to >= 0 && from !== to) onMove(sourceId, to - from);
  };

  return (
    /* v8 ignore start: as below, for the strip's own children */
    <Box
      /* v8 ignore stop */
      sx={{display: 'flex', alignItems: 'flex-end', gap: 0.5, px: 1, pt: 0.5, bgcolor: 'action.hover'}}
    >
      {/* v8 ignore start: compiler cache check. The `tabs.map` closures below write refs, so the compiler never memoizes that block, every render of the strip hands its children a new tab list, and the operands after it are never compared */}
      <Box ref={strip} sx={{position: 'relative', minWidth: 0}}>
        <Tabs
          /* v8 ignore stop */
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
              onContextMenu={(event) => {
                event.preventDefault();
                openMenu(tab.id, {element: event.currentTarget, position: {top: event.clientY, left: event.clientX}});
              }}
              onPointerDown={(event) => {
                // Touch and pen only: a mouse has right-click, and a slow click is not a request for a menu.
                if ((event.pointerType !== 'touch' && event.pointerType !== 'pen') || event.button !== 0) return;
                const element = event.currentTarget;
                cancelPress();
                press.current = setTimeout(() => openMenu(tab.id, {element, position: null}), LONG_PRESS_MS);
              }}
              onPointerUp={cancelPress}
              onPointerLeave={cancelPress}
              draggable
              onDragStart={() => {
                cancelPress();
                dragged.current = tab.id;
              }}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                drop(tab.id);
              }}
              label={
                <TabLabel
                  tab={tab}
                  isDefault={tab.id === defaultId}
                  hidden={tab.id === editingId}
                  onClose={tab.id === activeId ? () => onMenuAction(tab, 'close') : null}
                />
              }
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
      {/* v8 ignore start: as above */}
      <Box sx={{alignSelf: 'center'}}>
        {/* v8 ignore stop */}
        <ToolbarIconButton label={labels.newView} onClick={onNew}>
          <AddIcon fontSize="small" />
        </ToolbarIconButton>
        {/* Outside the tabs, since a tab cannot hold a button; it acts on the tab in front. */}
        <ToolbarIconButton
          label={labels.viewMenu}
          onClick={(event) => openMenu(activeId, {element: event.currentTarget, position: null})}
        >
          <MoreVertIcon fontSize="small" />
        </ToolbarIconButton>
      </Box>
      {menu && menuTab && (
        /* v8 ignore start: as above */
        <ViewTabMenu
          /* v8 ignore stop */
          open={menu.open}
          anchor={menu.anchor}
          tab={menuTab}
          isDefault={menuTab.id === defaultId}
          isFirst={menuIndex === 0}
          isLast={menuIndex === tabs.length - 1}
          onRename={() => {
            closeMenu(false);
            onEditingChange(menuTab.id);
          }}
          onAction={(action) => {
            closeMenu(true);
            onMenuAction(menuTab, action);
          }}
          onMove={(by) => {
            closeMenu(true);
            onMove(menuTab.id, by);
          }}
          onClose={() => closeMenu(true)}
          onExited={() => {
            if (restoreFocus.current && menu.anchor.element.isConnected) menu.anchor.element.focus();
            setMenu(null);
          }}
        />
      )}
      <Box sx={{flex: 1}} />
      {/* v8 ignore start: as above */}
      <Typography
        /* v8 ignore stop */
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
      {end}
    </Box>
  );
}

interface TabLabelProps {
  readonly tab: DeviceTab;
  readonly isDefault: boolean;
  readonly hidden: boolean;
  /** Set on the tab in front, which shows a close mark. */
  readonly onClose: (() => void) | null;
}

function TabLabel({tab, isDefault, hidden, onClose}: Readonly<TabLabelProps>) {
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
      {/*
        A mouse shortcut, hidden from assistive tech: a tab cannot hold a button (axe
        nested-interactive), and the menu's Close tab is the keyboard path.
      */}
      {onClose && (
        <CloseIcon
          fontSize="inherit"
          aria-hidden
          onClick={(event) => {
            event.stopPropagation();
            onClose();
          }}
          onPointerDown={(event) => event.stopPropagation()}
          sx={{ml: 0.5, borderRadius: '50%', color: 'text.secondary', '&:hover': {bgcolor: 'action.hover'}}}
        />
      )}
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
