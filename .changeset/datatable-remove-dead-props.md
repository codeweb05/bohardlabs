---
'@vt-labs/datatable': major
---

Removed 13 `DataTableProps` that were declared but never did anything. Setting them has never had any effect, so deleting them from your JSX changes nothing at runtime; TypeScript will now flag each one that is still passed. The removed props: `enableVirtualization`, `virtualRowHeight`, `virtualOverscan` (no virtualization was ever wired), `loadingMessage` (use the `loading` entry in `labels`), `enableSelectAll` (the header checkbox comes with `enableRowSelection`), `allowMultipleExpanded`, `ariaDescribedBy`, `onCellClick`, `onCellDoubleClick`, `onEditStart`, `onEditEnd`, `enableInlineEdit` (inline editing is driven by a column's `enableEditing` and `editConfig` plus `onRowEdit`) and `editMode`. The exported `CellEventHandlers` type held only `onCellClick` and `onCellDoubleClick`, so it is removed too, and `TableEventHandlers` loses `onCellClick`, `onCellDoubleClick`, `onEditStart` and `onEditEnd`.
