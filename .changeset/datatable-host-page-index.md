---
'@vt-labs/datatable': minor
---

The host can hold the current page. `pageIndex` (zero-based) names the page, and the table follows it whenever it changes, so a filter drawn outside the table can send the list back to page one by setting it to 0; the move reaches `onServerStateChange` as one emit. `onPageIndexChange(pageIndex)` reports the table's own moves: its pager, and its reset to page one on a search or filter change. It is not called for a change `pageIndex` made. On mount `pageIndex` wins over the URL, a saved view and the stored entry; a value that is not a whole number of 0 or more is ignored. Without `pageIndex` the table keeps its own page as before.
