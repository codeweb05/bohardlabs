---
'@vt-labs/datatable': patch
---

Fullscreen now covers the host's chrome. The fullscreen table sat at `zIndex.appBar + 1` (1101), under a permanent nav drawer (1200) and an app bar on MUI's clipped-drawer recipe (`zIndex.drawer + 1`), which covered its left columns and its toolbar. It now sits at `zIndex.modal - 1`, above both and still under the table's own menus, popovers, filter panel and dialogs.
