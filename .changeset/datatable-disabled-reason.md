---
'@vt-labs/datatable': minor
---

`RowAction.disabledReason` says why an action is disabled for a row: a string, or `(row) => string | undefined`. On a row where the action is disabled, the reason shows as a second line under the label, in the desktop row menu and the card menu, and is the item's accessible description. A menu that holds a reasoned item lets the arrow keys reach disabled items so the reason is read; pressing Enter on one still does nothing. Actions without a reason are unchanged.
