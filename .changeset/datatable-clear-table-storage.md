---
'@vt-labs/datatable': minor
---

`clearTableStorage(tableId)` removes everything the table keeps in `localStorage` for an id: the state entry, the tabs open with `views`, and the built-in store's saved views. Call it when a different user signs in on the same browser, so the last user's searches and views are gone. `getViewsStorageKey(tableId)` and `getSavedViewsStorageKey(tableId)` name the two view keys, beside `getTableStateStorageKey`.
