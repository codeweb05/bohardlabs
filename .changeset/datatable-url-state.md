---
'@vt-labs/datatable': minor
---

Tables can keep their filters, search, sort and page in the URL. Pass `urlState`: `useBrowserUrlState()` works with the browser's history and no router, and the docs show how to wrap TanStack Router, React Router or Next.js in a few lines. `serializeTableSearch` / `parseTableSearch` are exported for adapters of your own. `getInitialServerState` and `useTableServerState` accept the URL so the first request matches.
