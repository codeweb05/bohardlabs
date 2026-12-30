---
'@vt-labs/datatable': minor
---

`filterPanelCloseSide?: 'start' | 'end'` picks which end of the filter panel's header holds its close button. The default, `'start'`, keeps the header as it was. `'end'` puts the title first, then "Clear all" while filters are active, then the close button at the right edge, to match side panels that close from the right. The close button keeps `labels.close` as its name, so a translated label works the same.
