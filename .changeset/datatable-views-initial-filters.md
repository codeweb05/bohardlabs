---
'@vt-labs/datatable': patch
---

With `views`, a first visit's tab now starts from `initialFilters` and `initialGlobalFilter` where the stored entry has none, as the table does without views. They were dropped, so the first query differed from the seed `getInitialServerState` gives for the same defaults and the page fetched twice.
