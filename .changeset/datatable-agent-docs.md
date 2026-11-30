---
'@vt-labs/datatable': patch
---

The package now ships a `docs/` folder of plain Markdown beside `dist`: `api.md` (every export, its props and their defaults), `recipes.md` (common tasks, from the showcase stories and guides) and `gotchas.md` (peers, providers, SSR, the theme and labels contract, the react-table 9 changes and deprecations, and the props that are declared but have no effect yet). The README points a coding agent at them. The type declarations now carry `@defaultValue` on the `DataTableProps` options whose default was missing, and an `@example` on `getTableStateStorageKey`. The `exportFileName` JSDoc now gives its real default, `'export'`; it used to say the table id. No runtime code changed.
