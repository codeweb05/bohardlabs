---
'@vt-labs/datatable': major
---

### Breaking changes

- On a phone, a tap on a card now opens the row whenever `onRowClick` is set: `cardTapAction` defaults to `'open'` in that case, and stays `'select'` without `onRowClick`. Selection moves to the card's checkbox and expansion to its chevron. Set `cardTapAction: 'select'` to keep the 1.x behaviour.

### Deprecations, removed in 3.0

- A column's `sortingFn` is now `sortFn`, react-table 9's name. `sortingFn` still works: it is read as `sortFn`, with one console warning per column in development. If a column sets both, `sortFn` wins.
