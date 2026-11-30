# 0014. The row detail panel is built inside the datatable

**Status:** decided, 2026-11-30.

## Context

Backlog item 9 is a panel that shows one row beside the list, with prev/next and `Escape`. On
2026-10-26 a consuming admin app asked to open a row's detail without leaving the list, and the
backlog left a choice open: build the panel inside `@vt-labs/datatable`, or publish a separate
side panel package that the table opens from `onRowClick` or a row action, and that other screens
could use on their own. A separate package would have left item 9 as the prev/next wiring only.

The parts that make the panel worth having all depend on table state: the index "12 of 248"
across pages, stepping past the last row of a server page by advancing the table's own
pagination, tracking the open row by row id through a refetch, highlighting and scrolling to the
open row, and closing when the user changes filters or switches a saved view. A package outside
the table would need a public API for each of those, on both sides, and every consumer would
wire them together the same way.

## Decision

Build it inside the table. `renderRowDetail` turns it on, `rowDetailPosition` picks right or
bottom, and it renders as an MUI `Drawer`, full screen on phones. Row actions get an
`openRowDetail()` in a second argument so a screen can open it from a menu as well as a click.
The design is in [the spec](../superpowers/specs/2026-11-30-datatable-views-url-detail.md#3-row-detail-panel-with-prevnext-9).

## What follows

- No new package. The datatable gains three props, five label keys and one exported type
  (`RowActionContext`), all minors.
- A screen that wants a side panel unrelated to a table still has nothing to import. If a second
  consumer asks for one, extract the drawer shell (header, focus handling, mobile full screen)
  then, and keep the table-specific stepping here.
- The panel makes the open row focusable (`tabIndex={-1}`). Keyboard navigation (item 7), when it
  lands, has to fold that into its roving tabindex rather than add a second focus model.
