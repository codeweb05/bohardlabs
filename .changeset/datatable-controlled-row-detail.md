---
'@vt-labs/datatable': minor
---

The row detail panel can be controlled. `rowDetailId` names the open row (`null` closes it), and the panel follows it whenever it changes, so a route param can open a row from a link. `onRowDetailChange(id, row)` reports the panel's own moves: a click, a row action, J or K, Escape, close, and the close a filter, search, sort or view change makes. It is not called for a change `rowDetailId` made. A `rowDetailId` that is not on the current page opens on `rowDetailRow`, the record the app fetched by id, with "-" for its place in the count; without it the panel opens once the row arrives. Without `rowDetailId` the panel behaves as before.
