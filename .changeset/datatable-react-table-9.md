---
'@vt-labs/datatable': major
---

### Breaking changes

- On a phone, a tap on a card now opens the row whenever `onRowClick` is set: `cardTapAction` defaults to `'open'` in that case, and stays `'select'` without `onRowClick`. Selection moves to the card's checkbox and expansion to its chevron. Set `cardTapAction: 'select'` to keep the 1.x behaviour.
