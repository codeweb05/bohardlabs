---
'@vt-labs/datatable': minor
---

A row can open in a detail panel beside the table. Pass `renderRowDetail` to render the panel's body: a row click opens it, and J or the down arrow steps to the next row, K or the up arrow to the previous one, across pages and server pages, with a "3 of 120" count over every page. Escape closes it and puts focus back on the row. `rowDetailPosition` picks `'right'` (the default) or `'bottom'`; on a phone the panel is full screen and a card tap opens it. `rowDetailTitle` sets the heading. The panel follows the row by its id (`row.id`, or `getRowId`), so a refetch that reorders the page leaves it on the same record. When `onRowClick` is set it keeps the click, and a row action opens the panel instead: `RowAction.onClick` now gets a second argument, `{openRowDetail}`, which a handler written for one argument can ignore. Code that calls `action.onClick(row)` itself now has to pass the context too. New type: `RowActionContext`. `cardTapAction` now defaults to `'open'` when `renderRowDetail` is set, as it already did with `onRowClick`.

New label keys: `rowDetail`, `rowDetailIndex`, `previousRow`, `nextRow`, `closeRowDetail`. A consumer passing a complete `DataTableLabels` object (rather than a `Partial`) has to add them.
