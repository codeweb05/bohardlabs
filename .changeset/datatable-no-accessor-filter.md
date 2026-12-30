---
'@vt-labs/datatable': patch
---

The filter panel no longer offers a control for a column with no `accessorKey` or `accessorFn` when the table filters its own rows. There was no value to match, so any filter on it emptied the table. The control stays when the column brings its own `filterFn`, and when `manualFiltering` leaves the filtering to a server.
