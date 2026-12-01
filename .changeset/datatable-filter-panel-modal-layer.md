---
'@vt-labs/datatable': patch
---

The filter panel opens at the modal layer. It was a temporary drawer at `zIndex.drawer` (1200), so an app bar on MUI's clipped-drawer recipe (`zIndex.drawer + 1`) covered its heading and close button and stayed undimmed by its backdrop. It now sits at `zIndex.modal`, as the row detail panel and every dialog do.
