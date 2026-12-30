---
'@vt-labs/datatable': patch
---

The full error state, shown in place of the rows when `isError` is set, is now announced by screen readers. Its title and message sit in a `role="alert"` region; the Retry button stays outside it, so it is not read as part of the message. Before, the panel had no live role and a failed read was silent.
