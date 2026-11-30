import BookmarksOutlinedIcon from '@mui/icons-material/BookmarksOutlined';
import {Box, List, ListItemButton, ListSubheader, Popover, TextField, Typography} from '@mui/material';
import {useId, useState} from 'react';

import {focusOnMount} from '../focusOnMount';
import {useLabels} from '../i18n';
import {ToolbarIconButton} from '../ToolbarIconButton';
import type {SavedView} from '../types';
import type {DeviceTab} from './deviceRecord';

interface SavedViewsMenuProps {
  /** Every stored view for the table. */
  readonly views: readonly SavedView[];
  /** The tabs open on this device, drafts included. */
  readonly tabs: readonly DeviceTab[];
  /** Bring an open tab to the front. */
  readonly onActivate: (id: string) => void;
  /** Open a view that has no tab yet. */
  readonly onOpen: (view: SavedView) => void;
}

interface Entry {
  readonly id: string;
  readonly name: string;
  readonly pick: () => void;
}

/**
 * Every view in one place: "Not open" for stored views with no tab, "Open in tabs" for the tabs
 * (drafts included), and a search over both. A list of buttons in a popover rather than a menu,
 * because a menu's typeahead would take the keys meant for the search field.
 */
export function SavedViewsMenu({views, tabs, onActivate, onOpen}: Readonly<SavedViewsMenuProps>) {
  const labels = useLabels();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [query, setQuery] = useState('');

  const close = () => setAnchor(null);
  const matches = (name: string) => name.toLowerCase().includes(query.trim().toLowerCase());

  const openIds = new Set(tabs.map(({id}) => id));
  const notOpen: Entry[] = views
    .filter((view) => !openIds.has(view.id))
    .map((view) => ({id: view.id, name: view.name, pick: () => onOpen(view)}))
    .filter(({name}) => matches(name));
  const inTabs: Entry[] = tabs
    .map((tab) => ({id: tab.id, name: tab.name ?? labels.untitledView, pick: () => onActivate(tab.id)}))
    .filter(({name}) => matches(name));

  return (
    <>
      <ToolbarIconButton label={labels.savedViews} onClick={(event) => setAnchor(event.currentTarget)}>
        <BookmarksOutlinedIcon fontSize="small" />
      </ToolbarIconButton>
      <Popover
        open={anchor !== null}
        anchorEl={anchor}
        onClose={close}
        anchorOrigin={{vertical: 'bottom', horizontal: 'left'}}
        slotProps={{
          paper: {role: 'dialog', 'aria-label': labels.savedViews, sx: {width: 280, maxHeight: 420}},
          transition: {onExited: () => setQuery('')},
        }}
      >
        <Box sx={{p: 1}}>
          <TextField
            fullWidth
            size="small"
            // The search takes focus as the popover opens, so typing starts filtering at once.
            inputRef={focusOnMount}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={labels.searchViews}
            slotProps={{htmlInput: {'aria-label': labels.searchViews}}}
          />
        </Box>
        <ViewGroup
          title={labels.viewsNotOpen}
          entries={notOpen}
          onPick={(entry) => {
            close();
            entry.pick();
          }}
        />
        <ViewGroup
          title={labels.viewsOpenInTabs}
          entries={inTabs}
          onPick={(entry) => {
            close();
            entry.pick();
          }}
        />
        {notOpen.length === 0 && inTabs.length === 0 && (
          <Typography variant="body2" color="text.secondary" sx={{px: 2, pb: 1.5}}>
            {labels.noViewsFound}
          </Typography>
        )}
      </Popover>
    </>
  );
}

interface ViewGroupProps {
  readonly title: string;
  readonly entries: readonly Entry[];
  readonly onPick: (entry: Entry) => void;
}

/** One titled group; an empty one is left out, so the search shows only what matched. */
function ViewGroup({title, entries, onPick}: Readonly<ViewGroupProps>) {
  const titleId = useId();
  if (entries.length === 0) return null;
  return (
    <List
      dense
      aria-labelledby={titleId}
      subheader={
        <ListSubheader id={titleId} sx={{lineHeight: 2.5}}>
          {title}
        </ListSubheader>
      }
    >
      {/* v8 ignore start: compiler cache check. The parent memoizes this element on its props and a group reads no context, so React never renders it with nothing changed, and the operands after `entries` are never compared */}
      {entries.map((entry) => (
        <li key={entry.id}>
          {/* v8 ignore stop */}
          <ListItemButton onClick={() => onPick(entry)}>{entry.name}</ListItemButton>
        </li>
      ))}
    </List>
  );
}
