---
'@vt-labs/datatable': patch
---

A number filter holding one number no longer crashes a table that filters its own rows. `initialFilters: [{id: 'amount', value: 5}]`, or `?amount=5` with `urlState`, threw `TypeError: val is not iterable`; it now keeps the rows equal to that number, as documented. Text typed into a number column that has no `filterConfig` is matched the same way: `15` used to be read as a range from 1 to 5.
