---
'@vt-labs/datatable': patch
---

`getInitialServerState` with `views` and `columns` now drops a saved view's sort and filters on columns the table no longer has, as the table does when it opens the tab. The seed kept them, so the first query asked for a column that the mount emit left out.
