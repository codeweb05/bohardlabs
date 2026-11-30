---
'@vt-labs/datatable': patch
---

`getInitialServerState` with `views` and a URL that decides now reads what the URL keeps on the device (`q=~`) and the filters it has no key for from the last active tab, as the table does, rather than from the local default view. The two disagreed when the default was not the tab in front, and the page fetched twice.
