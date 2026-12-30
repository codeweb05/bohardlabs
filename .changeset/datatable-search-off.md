---
'@vt-labs/datatable': patch
---

`enableGlobalFilter={false}` now turns the search off, not only its box, in a table that filters its own rows. A stored search or an `initialGlobalFilter` used to keep hiding rows with nothing on screen to clear it. With `manualFiltering` nothing changes: the search is still part of the state sent to the server.
