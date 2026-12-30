# 0015. `@vt-labs/admin-ui` starts with the stat tile and the timeline

**Status:** decided, 2026-12-30.

## Context

The promptiva admin web app asked for two components on 2026-12-30: a stat tile that can act
as a filter toggle, and a day-grouped, cursor-paged timeline. It needs them for a device
events screen (four tiles over an event log) and a person's change history (entries that
expand to show the fields that changed). Neither belongs to an existing package. The
datatable renders rows of one shape in columns; a timeline is grouped by day, has no
columns and pages with a single "Show older" button, so building it inside the table would
add a second component behind one entry point. Form and image-editor are unrelated.

[The admin-ui-kit plan](../superpowers/plans/open/2026-08-28-admin-ui-kit-package.md) already
reserves `@vt-labs/admin-ui` for the small MUI pieces an admin screen renders. It was written
as a port of nine skipwash components and, under [decision 0008](0008-target-consumers.md),
gets rewritten as a design when it is picked up.

## Decision

Both components go in `@vt-labs/admin-ui`, as its first release (`0.1.0`), published rather
than private because a consumer is waiting for them.

- **What ships:** `StatTile`, `StatTileRow`, `TimelineList`, `DEFAULT_TIMELINE_LIST_LABELS`, and
  their prop types, plus `StatusTone`, the five tones both components share.
- **Labels:** `TimelineList` takes `labels?: Partial<TimelineListLabels>` merged over
  `DEFAULT_TIMELINE_LIST_LABELS`, the table's pattern without a provider. `StatTile` has no
  words of its own; every string it shows is a prop. A package-wide labels provider is left
  until a third component needs one, and adding it then is a minor.
- **Dates:** grouping and the default header and time text use `Intl` only, in the `locale`
  and `timeZone` the host passes. Today and yesterday come from `Intl.RelativeTimeFormat`, so
  no English is built in; `formatDayLabel` lets the host use its own words.
- **Peers:** React 19 and MUI 9 (`@mui/material`, `@mui/icons-material`, Emotion), like form
  and image-editor. No React Compiler, so the components do not depend on its memoisation.

## What follows

- The admin-ui-kit plan's Task 1 (scaffolding) is done by this change. Its labels context
  is not built, and the plan's port tasks wait for the rewrite decision 0008 asks for.
- A new `TimelineListLabels` key is a minor, by the same reasoning as
  [decision 0010](0010-new-label-key-is-a-minor.md).
- The timeline holds its expanded entries in its own state. If a host needs to open one from
  outside (a deep link), a controlled `expandedIds` prop is the minor that adds it.
