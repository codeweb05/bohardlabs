---
'@vt-labs/datatable': patch
---

The row detail panel now sits at the theme's modal layer, as a modal dialog does. It sat at the drawer layer, where MUI puts a temporary drawer, so an app bar at `zIndex.drawer + 1` (MUI's clipped-drawer layout) covered its heading and its previous, next and close buttons. The panel is now named by its heading, so a screen reader announces the row it opened on, not "Row detail" every time. A test that found the panel with `getByRole('dialog', {name: 'Row detail'})` now finds it by the row's title, or with `getByRole('dialog')`.
