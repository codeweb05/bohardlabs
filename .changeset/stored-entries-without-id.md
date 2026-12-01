---
'@vt-labs/datatable': patch
---

`getInitialServerState` no longer throws on stored sorts or filters holding an entry that names no column, such as `null`. It skips that entry and keeps the rest, with or without `views`. Before, with `views: true` and `columns`, one `null` entry in the stored state threw a `TypeError` while the page was still building its first query.
