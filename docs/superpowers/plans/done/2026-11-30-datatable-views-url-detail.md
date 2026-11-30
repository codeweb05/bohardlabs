# Datatable URL State, Saved Views and Row Detail Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship three opt-in `@vt-labs/datatable` features as minors: filters, search, sort and page in
the URL (#3); saved views as browser-style tabs (#2); and a row detail panel with prev/next (#9).

**Architecture:** One internal addition to `useDataTableState`, `applySnapshot`, lets a mounted table
take a whole new state (back/forward, a tab switch). URL state is a pure codec
(`serializeTableSearch` / `parseTableSearch`) plus a hook that reads and writes through a
router-agnostic adapter, with one zero-dependency adapter over the History API
(`useBrowserUrlState`) and no router binding. Saved views are a pure
device-record reducer, a store adapter (localStorage by default) and a tab strip above the toolbar;
they reuse the URL codec to match a URL to a tab. The row detail panel is an MUI `Drawer` rendered by
the table, tracking the open row by id and driving the page itself when prev/next crosses a page.

**Tech Stack:** React 19, MUI 7/9, `@tanstack/react-table` 9.3.1, the browser History API,
Vitest, Storybook with `@storybook/addon-vitest` and the axe gate. No new dependency or peer.

**Spec:** [`../../specs/2026-11-30-datatable-views-url-detail.md`](../../specs/2026-11-30-datatable-views-url-detail.md).
Its "Where the code disagrees with the brief" and "Decisions not in the brief" sections are what
review settles before Task 1.

**Sequencing:** Phase A (#3), then Phase B (#2), then Phase C (#9). B reuses A's codec and A's
`applySnapshot` wiring; C is independent of both but goes last so B's "tab switch closes the panel"
lands against a panel that exists (C adds that hook-up). Line numbers below are from `31780e8`;
re-grep before starting.

**Revised at review (2026-11-30):** the first draft's TanStack Router binding, its
`@vt-labs/datatable/tanstack-router` subpath and the optional `@tanstack/react-router` peer are
dropped. Task 8 is now the built-in browser adapter; router wiring is recipe code in Task 10.
The task count is unchanged.

## Global Constraints

- Every new export goes through `src/index.ts` and is added to `PUBLIC_API` in
  `src/index.test.ts` in the same commit. No new entry point.
- No router is imported anywhere in `packages/datatable/src`, not even as a devDependency for a
  story. No new peer.
- SSR: nothing in the URL code touches `window`, `document` or `history` at import time or during
  a server render.
- Every user-facing string is a `DataTableLabels` key with an English default in `DEFAULT_LABELS`
  ([decision 0010](../../../decisions/0010-new-label-key-is-a-minor.md): each new key is a minor).
- No hardcoded colours: theme tokens only (`action.selected`, `divider`, `text.secondary`).
- Icons deep-path only (`@mui/icons-material/Close`).
- No new runtime dependency. Drag reorder reuses the pointer handling `ColumnOrdering` already has.
- Coverage for `@vt-labs/datatable` stays at 100% (`vitest.config.ts`).
- Every story with behaviour has a `play` function and passes `parameters.a11y.test = 'error'`.
  New features get their own story files beside the source, not more of `DataTable.stories.tsx`.
- Checks run only through `check-agent` (CLAUDE.md, "Checks"). Every "Run" step below means: send
  `check-agent` the worktree path and the command, and paste what it printed.
- Every commit passes `pre-commit`, which typechecks datatable whenever one of its `.ts`/`.tsx`
  files is staged; that is why types and their first use land together.
- One changeset per phase, `minor`, written for someone who did not read the diff. No em-dashes in
  changesets, docs, MDX or comments.
- Each phase's last task updates `docs/packages/datatable/roadmap.md` and `docs/roadmap.md` in the
  same commit as its docs and changeset.

## Review Focus

1. **A user change mistaken for an applied one, or the reverse.** `applySnapshot` must not reset
   `pageIndex`, must not clear selection unless the page changed, must not write the URL when the
   source is the URL, and must emit `onServerStateChange` exactly once. Pinned by Task 1 and Task 5.
2. **The first fetch.** With `urlState` or `views` on, the page's seed (`getInitialServerState`,
   `useTableServerState`) must equal the table's mount emit, or every load fires two requests.
   Pinned by Task 7 and Task 20.
3. **Precedence.** URL, then default view, then #1 storage, then defaults; a URL with any owned key
   is authoritative for every slice. Pinned by Task 4 and Task 14.
4. **History pollution.** Search typing must replace; mount normalisation and tab switches must
   replace; back/forward must not write at all. Pinned by Task 5.
5. **`window` during a server render, or at import.** Pinned by Task 8's SSR tests.
6. **Losing a user's views.** Closing a named tab never deletes; a view deleted on the server stays
   open as a draft; a failed save is visible and retryable. Pinned by Tasks 12, 14 and 15.
7. **The panel stepping into nowhere** when the next server page is slow, empty, errored, or
   `placeholderData` keeps the old rows. Pinned by Task 23 and Task 24.
8. **Focus.** Focus enters the panel on open and returns to the row (or card) on close. Pinned by
   Task 26 and the stories in Task 27.

## Decisions this plan needs

Reviewed 2026-11-30. D1, D2 and D4 to D10 were accepted as written. D3 was changed, and the
TanStack Router binding (the first draft's Task 8, its subpath and its optional peer) was dropped
at the same review, so nothing in this plan depends on a router.

| #   | Question                                                      | Spec's answer                                                                                  | Tasks  |
| --- | ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ------ |
| D1  | Add `size` to the URL                                         | yes                                                                                            | 2, 4   |
| D2  | Value cap and overflow marker                                 | 200 chars, `~`                                                                                 | 3      |
| D3  | How back/forward reaches the table                            | optional `subscribe` on the adapter; identity re-read kept as the fallback (changed at review) | 5, 8   |
| D4  | Widen `getInitialServerState` / `useTableServerState`         | yes, additive options                                                                          | 7, 20  |
| D5  | Unnamed tabs are device-local drafts                          | yes                                                                                            | 12, 14 |
| D6  | First tab ever seeds from #1 preferences, not column defaults | #1 preferences                                                                                 | 14     |
| D7  | Density, wrap, grouping per view                              | no, device-wide                                                                                | 11     |
| D8  | Row click with both `onRowClick` and `renderRowDetail`        | `onRowClick` wins                                                                              | 26     |
| D9  | `RowAction.onClick` second argument                           | `{openRowDetail}`                                                                              | 26     |
| D10 | Labels instead of string props for the panel                  | labels                                                                                         | 25     |

## File structure

```
packages/datatable/src/
├── useDataTableState.ts            # + applySnapshot (internal)
├── url/
│   ├── searchCodec.ts              # serializeTableSearch, parseTableSearch (exported)
│   ├── filterCodec.ts              # per filterConfig.type encode/decode, escaping, cap
│   ├── useUrlState.ts              # read on mount, on subscribe and on adapter change; write with push/replace
│   ├── useBrowserUrlState.ts       # built-in adapter: history + popstate, SSR-safe (exported)
│   └── *.test.ts(x)
├── views/
│   ├── viewState.ts                # live state <-> SavedViewState, stale columns
│   ├── deviceRecord.ts             # pure reducer over the open tabs
│   ├── localViewStore.ts           # the default DataTableViewStore (private)
│   ├── useSavedViews.ts            # load resolution, reconcile, autosave
│   ├── ViewTabs.tsx                # the strip
│   ├── ViewTabMenu.tsx             # rename/duplicate/default/reset/close/delete/move
│   ├── SavedViewsMenu.tsx          # search + "Not open" / "Open in tabs"
│   ├── ViewDialogs.tsx             # close-draft and delete confirmations (on ConfirmDialog)
│   ├── SavedViews.stories.tsx
│   └── *.test.ts(x)
├── rowDetail/
│   ├── rowDetailMath.ts            # index, keys to ignore
│   ├── useRowDetail.ts             # open id, step, page crossing
│   ├── RowDetailPanel.tsx          # the Drawer
│   ├── RowDetail.stories.tsx
│   └── *.test.ts(x)
└── url/UrlState.stories.tsx
```

---

# Phase A: URL state (#3)

### Task 1: `applySnapshot` on the state hook

**Files:**

- Modify: `packages/datatable/src/useDataTableState.ts`
- Test: `packages/datatable/src/useDataTableState.test.ts`

**Interfaces:**

- Consumes: the existing slice setters and `onServerStateChange` emit.
- Produces: `applySnapshot(snapshot: TableSnapshot, options: {source: 'url' | 'view'}): void` on
  the hook's return, where `TableSnapshot` is `Partial<ServerTableState>` plus the four layout
  slices. Internal; not exported from `index.ts`. Exposes `lastChangeSource` for the URL writer.

- [x] **Step 1: Write the failing tests**

  - `applies every slice in a snapshot in one commit`: one render, all slices updated.
  - `keeps the snapshot's page index instead of resetting it`: snapshot with filters and `pageIndex: 3` ends on page 3.
  - `emits onServerStateChange once per snapshot`.
  - `leaves slices the snapshot omits unchanged`.
  - `clears selection only when the page changed in server mode`.
  - `marks the change with its source so a writer can skip it`.
  - `a later user change is marked as user-driven again`.

- [x] **Step 2: Run** `vitest run --project @vt-labs/datatable src/useDataTableState.test.ts`. Expected: the new tests fail.

- [x] **Step 3: Implement.** Batch the setters inside one state update; bypass the filter-resets-page path; tag the change.

- [x] **Step 4: Run** the same command. Expected: all pass, existing tests unchanged.

- [x] **Step 5: Commit** both files: `refactor(datatable): let the table state take a whole snapshot after mount`.

---

### Task 2: The search codec

**Files:**

- Create: `packages/datatable/src/url/filterCodec.ts`, `packages/datatable/src/url/searchCodec.ts`
- Test: `packages/datatable/src/url/filterCodec.test.ts`, `packages/datatable/src/url/searchCodec.test.ts`

**Interfaces:**

- Produces: `serializeTableSearch(state, options): URLSearchParams`,
  `parseTableSearch(params, options): ParsedTableSearch`, types `TableSearchOptions`,
  `ParsedTableSearch` (shapes in the spec). Not yet exported from `index.ts` (Task 6).

- [x] **Step 1: Write the failing tests**

  - `round-trips a text filter`, `... a single select`, `... a multi select`, `... a select whose option values are numbers`, `... a boolean`, `... a number`, `... a number range with open ends`, `... a date`, `... a date range with open ends`, `... a custom JSON value`.
  - `escapes commas and backslashes inside select tokens`.
  - `writes sort as comma-separated ids with a minus for descending`.
  - `writes page 1-based and omits page 1`.
  - `omits sort and size equal to their defaults`.
  - `omits an empty search`.
  - `gives no key to a column without filterConfig or not filterable`.
  - `leaves a column whose id is a reserved key out of the URL`.
  - `parse returns only the slices present`.
  - `parse reads a missing page as absent, not as page 1` (the hook applies defaults, not the codec).

- [x] **Step 2: Run** `vitest run --project @vt-labs/datatable src/url`. Expected: fail (modules missing).

- [x] **Step 3: Implement** both modules as pure functions; no `window`, no React.

- [x] **Step 4: Run** the same. Expected: pass.

- [x] **Step 5: Commit** the four files: `feat(datatable): add a codec between table state and url search params`.

---

### Task 3: The cap, the `~` marker and unreadable input

**Files:**

- Modify: `packages/datatable/src/url/filterCodec.ts`, `packages/datatable/src/url/searchCodec.ts`
- Test: the same two test files

**Interfaces:**

- Produces: `ParsedTableSearch.keptLocal`, `ParsedTableSearch.ignored` populated.

- [x] **Step 1: Write the failing tests**

  - `writes a value over 200 characters as the kept-locally marker`.
  - `reports a kept-locally key in keptLocal and not in state`.
  - `escapes a literal value starting with a tilde`.
  - `skips an unknown sort column and reports it`.
  - `skips page=abc, page=0 and page=-1 and reports each`.
  - `skips a select token with no matching option and keeps the others`.
  - `skips broken JSON for a custom filter`.
  - `does not write a custom value that cannot be serialized`.
  - `never throws on arbitrary input` (table-driven: 30 junk strings per key).

- [x] **Step 2: Run** `vitest run --project @vt-labs/datatable src/url`. Expected: the new tests fail.

- [x] **Step 3: Implement.**

- [x] **Step 4: Run** the same. Expected: pass.

- [x] **Step 5: Commit**: `feat(datatable): cap long url values and skip unreadable ones without throwing`.

---

### Task 4: Reading the URL on mount, with precedence

**Files:**

- Create: `packages/datatable/src/url/useUrlState.ts`
- Modify: `packages/datatable/src/useDataTableState.ts` (accept a resolved initial state from the URL layer)
- Test: `packages/datatable/src/url/useUrlState.test.tsx`

**Interfaces:**

- Consumes: Task 2/3 codec; `DataTableUrlState`; the #1 stored entry; `applySnapshot`.
- Produces: `resolveInitialState({url, view, stored, defaults})`, a pure function (also used by
  Task 7 and Task 14), and `useUrlState(urlState, ...)`.

- [x] **Step 1: Write the failing tests**

  - `takes every slice from the URL when it holds any owned key`.
  - `treats a missing key as default when the URL holds another owned key`.
  - `falls through to the stored entry when the URL holds no owned key`.
  - `fills a kept-locally key from the stored entry`.
  - `drops a kept-locally key the stored entry does not have`.
  - `never takes column layout, density or wrap from the URL`.
  - `normalises the URL on mount with replace` (adapter spy).
  - `warns once per key and reason in development and never in production`.

- [x] **Step 2: Run** `vitest run --project @vt-labs/datatable src/url`. Expected: fail.

- [x] **Step 3: Implement.** The view layer slot in `resolveInitialState` takes `undefined` until Phase B.

- [x] **Step 4: Run** the same. Expected: pass.

- [x] **Step 5: Commit**: `feat(datatable): seed table state from the url ahead of stored state`.

---

### Task 5: Writing the URL, and back/forward

**Files:**

- Modify: `packages/datatable/src/url/useUrlState.ts`
- Test: `packages/datatable/src/url/useUrlState.test.tsx`

- [x] **Step 1: Write the failing tests**

  - `pushes on a page change`, `... a page size change`, `... a filter change`, `... a sort change`, `... clear all`.
  - `replaces on a search-only change`.
  - `writes once, as a push, when a filter change also resets the page`.
  - `keeps params the table does not own`.
  - `applies the URL when subscribe notifies and the search differs`.
  - `unsubscribes on unmount and when the adapter changes`.
  - `applies the URL when the adapter object changes and the search differs` (the fallback for adapters without `subscribe`).
  - `does nothing when the read returns what the table last wrote` (echo, from either signal).
  - `reads once when an adapter with subscribe also changes identity for the same URL`.
  - `does not write back a state that came from the URL`.
  - `emits onServerStateChange once per back step`.

- [x] **Step 2: Run** `vitest run --project @vt-labs/datatable src/url`. Expected: fail.

- [x] **Step 3: Implement.** Track the last written or applied string; compare on every `subscribe` notification and on adapter identity change.

- [x] **Step 4: Run** the same. Expected: pass.

- [x] **Step 5: Commit**: `feat(datatable): write table state to the url and follow back and forward`.

---

### Task 6: The `urlState` prop and the exports

**Files:**

- Modify: `packages/datatable/src/types.ts` (`DataTableUrlState` with the optional `subscribe`, `urlState` prop with JSDoc in the persistence group), `packages/datatable/src/DataTable.tsx`, `packages/datatable/src/index.ts`
- Test: `packages/datatable/src/index.test.ts`, `packages/datatable/src/DataTable.urlState.test.tsx` (create)

- [x] **Step 1: Write the failing tests**

  - `index.test.ts`: `PUBLIC_API` gains `serializeTableSearch`, `parseTableSearch`; type-level checks for `DataTableUrlState`, `TableSearchOptions`, `ParsedTableSearch`.
  - `renders the URL's filter and page on mount` (in-memory adapter).
  - `behaves exactly as before when urlState is not passed` (no adapter calls, same mount emit).

- [x] **Step 2: Run** `vitest run --project @vt-labs/datatable src/index.test.ts src/DataTable.urlState.test.tsx`. Expected: fail.

- [x] **Step 3: Implement.**

- [x] **Step 4: Run** the same. Expected: pass.

- [x] **Step 5: Commit**: `feat(datatable): add the urlState prop`.

---

### Task 7: Seed the page's first query from the URL

**Files:**

- Modify: `packages/datatable/src/getInitialServerState.ts`, `packages/datatable/src/useTableServerState.ts`
- Test: `packages/datatable/src/getInitialServerState.test.ts`, `packages/datatable/src/useTableServerState.test.ts`

**Interfaces:**

- Consumes: `resolveInitialState` from Task 4.
- Produces: an optional third argument `{search?, columns?}` on `getInitialServerState`; the same
  two fields on `useTableServerState`'s options.

- [x] **Step 1: Write the failing tests**

  - `seeds from the URL when search holds an owned key`.
  - `ignores search when columns are missing, with a dev warning` (cannot parse filters without them).
  - `matches the table's mount emit for the same URL and storage` (render both, compare).
  - `is unchanged when the options are omitted`.

- [x] **Step 2: Run** `vitest run --project @vt-labs/datatable src/getInitialServerState.test.ts src/useTableServerState.test.ts`. Expected: fail.

- [x] **Step 3: Implement.**

- [x] **Step 4: Run** the same. Expected: pass.

- [x] **Step 5: Commit**: `feat(datatable): seed the first server query from the url`.

---

### Task 8: The built-in browser adapter

**Files:**

- Create: `packages/datatable/src/url/useBrowserUrlState.ts`
- Modify: `packages/datatable/src/index.ts`
- Test: `packages/datatable/src/url/useBrowserUrlState.test.tsx`, `packages/datatable/src/url/useBrowserUrlState.ssr.test.tsx` (node environment, `react-dom/server`), `packages/datatable/src/index.test.ts`

Read the `library-boundaries` skill first.

**Interfaces:**

- Consumes: `DataTableUrlState` from Task 6.
- Produces: `useBrowserUrlState(): DataTableUrlState`, exported from the root.

- [x] **Step 1: Write the failing tests**

  - `reads window.location.search`.
  - `pushes a new entry, keeping path, hash and history.state`.
  - `replaces without a new entry`.
  - `notifies subscribers on popstate and stops after unsubscribe`.
  - `does not notify for its own pushState or replaceState`.
  - `back after a filter change restores the previous rows` (with a `DataTable`).
  - `importing the module touches no browser global` (node environment, no `window`).
  - `renders on the server without touching window` (`renderToString`).
  - `applies the URL after hydration` (`hydrateRoot` over server markup; the table shows the URL's filter after the first effect).
  - `index.test.ts`: `PUBLIC_API` gains `useBrowserUrlState`; the root graph reaches no router package.

- [x] **Step 2: Run** `vitest run --project @vt-labs/datatable src/url src/index.test.ts`. Expected: fail.

- [x] **Step 3: Implement** with `useSyncExternalStore`: the server snapshot is an inert adapter
      (empty `read`, no-op `write` and `subscribe`), the client snapshot the live one, both
      module-level so identity changes only at hydration.

- [x] **Step 4: Run** the same. Expected: pass.

- [x] **Step 5: Commit** the files by name: `feat(datatable): add a zero-dependency browser url state adapter`.

---

### Task 9: URL state stories

**Files:**

- Create: `packages/datatable/src/url/UrlState.stories.tsx`

Read the `storybook-stories` skill first.

- [x] **Step 1: Write the stories with `play` functions.**

  - `InMemory`: a fake address bar and Back/Forward buttons over an in-memory adapter. `play`:
    filter Status to pending, go to page 2, search "acme", assert the bar reads
    `?q=acme&status=pending` (page reset by the search), press Back twice, assert the rows and bar.
  - `SharedLink`: mounts with `?sort=-created&status=failed&page=2`; `play` asserts the chip, the
    sort arrow and "page 2".
  - `Browser`: `useBrowserUrlState` against the story iframe's real history; `play` filters,
    asserts `location.search`, calls `history.back()`, and asserts the rows. Resets the URL in
    a `beforeEach` so story order does not matter.

- [x] **Step 2: Run** `vitest run --project storybook src/url`. Expected: pass, axe clean.

- [x] **Step 3: Commit**: `test(datatable): add url state stories`.

---

### Task 10: Docs, changeset and roadmap for #3

**Files:**

- Create: `.changeset/datatable-url-state.md` (`minor`, text in the spec)
- Modify: `packages/datatable/docs/api.md` (DataTable props: `urlState`; `DataTableUrlState` including `subscribe`; `useBrowserUrlState`; a URL state section with the key table; the seeding helpers' new options), `packages/datatable/docs/recipes.md` (URL state: `useBrowserUrlState` first, then short consumer-side wiring for TanStack Router, React Router and Next.js App Router, each a few lines that read and write the raw search string; the package depends on none of them), `packages/datatable/docs/gotchas.md` (a new URL state section: a router that validates or reshapes search params, such as TanStack Router's `validateSearch` or a schema in any router, must let the table's keys through untouched; one owner of the URL, so no `useBrowserUrlState` beside a router; SSR renders defaults until hydration; one table per URL; reserved ids; the 200-character cap; `%2C`), `packages/datatable/README.md` (one paragraph under Persistence; the new export under Public surface), `docs/packages/datatable/roadmap.md` (row 3: `done (date)`), `docs/roadmap.md` (backlog counts)

- [x] **Step 1: Write** the docs and the changeset. Follow the `shipping-a-change` skill.

- [x] **Step 2: Run** `pnpm format:check` and `pnpm lint` through check-agent. Expected: clean.

- [x] **Step 3: Commit** every file by name: `docs(datatable): document url state`.

---

# Phase B: Saved views (#2)

### Task 11: View state and stale columns

**Files:**

- Create: `packages/datatable/src/views/viewState.ts`
- Modify: `packages/datatable/src/types.ts` (`SavedView`, `SavedViewState`, `DataTableViewStore`)
- Test: `packages/datatable/src/views/viewState.test.ts`

**Interfaces:**

- Consumes: `toColumnPreferences`, `dropStaleColumns`, `readPinning` from `storage/preferences.ts`.
- Produces: `toViewState(live, columns): SavedViewState`, `fromViewState(view, columns): TableSnapshot`,
  `readViewState(value: unknown): SavedViewState | null`, `viewKey(state, columns): string`
  (the canonical serialized form, page left out, built on `serializeTableSearch`).

- [x] **Step 1: Write the failing tests**

  - `stores layout as preferences only`.
  - `never stores the page number, density, wrap or grouping`.
  - `drops columns that no longer exist from every slice on load`.
  - `rejects a non-object or wrong-version state without throwing`.
  - `gives two states with the same filters in a different order the same key`.
  - `ignores the page in the key`.

- [x] **Step 2: Run** `vitest run --project @vt-labs/datatable src/views`. Expected: fail.

- [x] **Step 3: Implement.**

- [x] **Step 4: Run** the same. Expected: pass.

- [x] **Step 5: Commit**: `feat(datatable): define saved view state`.

**As built:**

- The functions take `ViewOptions` (`{columns, defaults: {sorting, pageSize, layout}}`) rather than
  the columns alone, because the layout defaults come from the `initial*` props.
- `viewKey` sorts the params, so key order does not matter, and treats any two `~` values for
  the same key as equal.

---

### Task 12: The device record

**Files:**

- Create: `packages/datatable/src/views/deviceRecord.ts`
- Test: `packages/datatable/src/views/deviceRecord.test.ts`

**Interfaces:**

- Produces: `DeviceRecord = {version: 1, tabs: {id, name: string | null, state}[], activeId}`, a
  reducer over actions `open`, `openDraft`, `close`, `activate`, `rename`, `duplicate`, `move`,
  `reset`, `update`, `adoptId`, `markDeleted`, and `readDeviceRecord(value: unknown)`.

- [x] **Step 1: Write the failing tests**

  - `opens a draft on the column defaults`.
  - `closing the last tab leaves one draft on the defaults`.
  - `closing the active tab activates its neighbour`.
  - `places a duplicate right after its original, named with the copy label`.
  - `a duplicate of a draft is a draft`.
  - `moves a tab left and right, clamped at the ends`.
  - `adopts a server id everywhere the old one appeared`.
  - `turns a tab whose view was deleted elsewhere into a draft with its old name`.
  - `reads a corrupt record as empty without throwing`.

- [x] **Step 2: Run** `vitest run --project @vt-labs/datatable src/views`. Expected: fail.

- [x] **Step 3: Implement.** Pure; no storage access.

- [x] **Step 4: Run** the same. Expected: pass.

- [x] **Step 5: Commit**: `feat(datatable): track open view tabs in a device record`.

**As built:**

- A tab carries `stored: boolean` beside `{id, name, state}`, so a view deleted elsewhere turns
  into a draft that keeps its old name.
- The reducer takes a context `{defaults, createId}`, so it stays pure; the table passes
  `crypto.randomUUID`.
- Duplicate activates the copy.
- `move` takes a signed `by` and clamps it, so Move left/right and a drag share one action.
- Runtime code avoids ES2023 array methods (`toSpliced`, `with`), so consumers' runtime
  requirements stay where they are.

---

### Task 13: The default localStorage store

**Files:**

- Create: `packages/datatable/src/views/localViewStore.ts`
- Modify: `packages/datatable/src/storage/storageKey.ts` (private key builders for both records)
- Test: `packages/datatable/src/views/localViewStore.test.ts`

- [x] **Step 1: Write the failing tests**

  - `lists nothing for a new table`.
  - `saves, lists and removes a view`.
  - `keeps at most one default`.
  - `returns the same id it was given`.
  - `survives a storage that throws on write` (quota, private mode) by rejecting, not throwing synchronously.
  - `ignores an entry that is not valid JSON`.

- [x] **Step 2: Run** `vitest run --project @vt-labs/datatable src/views`. Expected: fail.

- [x] **Step 3: Implement.**

- [x] **Step 4: Run** the same. Expected: pass.

- [x] **Step 5: Commit**: `feat(datatable): keep saved views in localStorage by default`.

**As built:**

- Saving a view with `isDefault: true` clears the flag on every other stored view, so the local
  store holds at most one default even when a caller forgets to save the old one. A remote
  `viewStore` is not required to do the same; the table saves both views itself.
- `createLocalViewStore(storage?)` takes the `Storage` to use, read lazily, so a test can hand
  it one that throws and a server render never touches `localStorage`.
- `isRecord` moved into `src/isRecord.ts`, shared by the three view modules.

---

### Task 14: Load resolution and reconcile

**Files:**

- Create: `packages/datatable/src/views/useSavedViews.ts`
- Modify: `packages/datatable/src/url/resolveInitialState.ts` (the view slot's doc), `packages/datatable/src/views/localViewStore.ts` (exports a sync `readLocalViews`)
- Test: `packages/datatable/src/views/useSavedViews.test.tsx`

- [x] **Step 1: Write the failing tests**

  - `activates the open tab whose key matches the URL`.
  - `opens a draft with the URL's filters on the current layout when no tab matches`.
  - `opens the default view when the URL holds no owned key`.
  - `falls back to the last active tab`.
  - `seeds the first tab ever from the stored preferences, not the column defaults`.
  - `renders from the cached tab state before list() resolves`.
  - `replaces a cached view with the server copy after list() unless it has unsaved changes`.
  - `keeps a tab open as a draft when its view is gone from the server`.
  - `does nothing and warns in development when views is set without tableId`.

- [x] **Step 2: Run** `vitest run --project @vt-labs/datatable src/views src/url`. Expected: fail.

- [x] **Step 3: Implement.**

- [x] **Step 4: Run** the same. Expected: pass.

- [x] **Step 5: Commit**: `feat(datatable): resolve the active view from the url, the default and the device`.

**As built:**

- `useSavedViews` takes the #1 `preferences` entry and an `apply(snapshot)` callback as inputs,
  so it never reaches into the table state hook; Task 20 wires both.
- `useUrlState.ts` needed no change. The hook feeds the matched view into the existing `view`
  slot of `resolveInitialState`, whose doc comment now says what the slot is.
- On a new device with a remote store, the first tab is provisional: when `list()` resolves with
  a default, that default replaces it, but only when neither the URL nor a local default decided
  the tab and the user has not touched anything yet.
- A tab with an update since mount keeps its local copy during reconcile; the server copy wins
  only for tabs the user has not changed.
- The local default is read synchronously (`readLocalViews`) when no `viewStore` is given, so the
  first render already shows it. A rejected `list()` keeps the cached tabs and warns in
  development.
- Two tests beyond the list: `views` off returns `null`, and a rejected `list()` keeps the cache.
- A draft opened from the URL holds the filters as the #3 codec decodes them, so a single select
  value is a plain value, not a one-element array. `viewKey` treats both the same.

---

### Task 15: Autosave and the indicator

**Files:**

- Modify: `packages/datatable/src/views/useSavedViews.ts`
- Test: `packages/datatable/src/views/useSavedViews.autosave.test.tsx`

- [x] **Step 1: Write the failing tests** (fake timers)

  - `writes the device record at once on every change`.
  - `debounces viewStore.save by 800 ms`.
  - `flushes a pending save on tab switch, on close and on unmount`.
  - `never sends a draft to the store`.
  - `naming a draft saves it`.
  - `reports saving while a save is in flight, saved after, failed after a rejection`.
  - `retry sends the latest state, not the failed one`.
  - `set as default saves both views whose flag changed`.

- [x] **Step 2: Run** `vitest run --project @vt-labs/datatable src/views`. Expected: fail.

- [x] **Step 3: Implement.**

- [x] **Step 4: Run** the same. Expected: pass.

- [x] **Step 5: Commit**: `feat(datatable): autosave saved views with a visible status`.

**As built:**

- The hook returns `status`, `retry()` and `setDefault(id, isDefault)` beside `dispatch`.
- `status` counts a change still waiting out the 800 ms as `saving`, not only a save in flight,
  so the indicator never says Saved over an edit the store has not seen.
- Renaming a stored tab saves at once, like naming a draft. A duplicate is saved at once as the
  copy, which is now in front.
- The local default store is debounced like a remote one, so both behave the same in tests and
  stories.
- `views` is updated optimistically when a view is sent; a store that answers with a new id has
  the tab and the view adopt it.
- `setDefault` can flag a view whose tab is not open, from the listed copy.
- `useCallback`/`useMemo` stay in the hook despite the React Compiler: their identities are
  effect dependencies (the unmount flush and the `list()` effect).
- The first test passed on its first run: the device record was already written at once in
  Task 12. Its "no save yet" assertion guards the debounce.

---

### Task 16: The tab strip

**Files:**

- Create: `packages/datatable/src/views/ViewTabs.tsx`
- Modify: `packages/datatable/src/i18n/labels.ts` (the views keys listed in the spec)
- Test: `packages/datatable/src/views/ViewTabs.test.tsx`

Read the `component-authoring` skill first.

- [x] **Step 1: Write the failing tests**

  - `renders a tablist with one tab per open view and the active one selected`.
  - `opens an untitled draft from the plus button`.
  - `renames on double-click; Enter commits, Escape cancels, an empty name stays in edit`.
  - `shows the saved, saving and failed status, and retry is a button`.
  - `shows no status on a draft`.
  - `scrolls when the tabs overflow` (MUI scrollable).
  - `every string comes from labels`.

- [x] **Step 2: Run** `vitest run --project @vt-labs/datatable src/views`. Expected: fail.

- [x] **Step 3: Implement.**

- [x] **Step 4: Run** the same. Expected: pass.

- [x] **Step 5: Commit**: `feat(datatable): add the saved view tab strip`.

**As built:**

- Three label keys beyond the spec's list: `viewName` (the rename field's accessible name,
  "View name" as in the mock), `moveTabLeft` and `moveTabRight` (Task 17's items). `cancel`
  already existed and is reused. The tablist is named "View tabs", so it does not share a name
  with the "Saved views" menu button.
- The new keys are required on `DataTableLabels`, per decision 0010. The Hindi story's complete
  label set gained Hindi strings for all of them.
- While a tab is renamed it keeps its place in the tablist with its label hidden, and the text
  field is laid over it, outside the tablist. A tab cannot hold an interactive child (axe
  `nested-interactive`).
- The tab being renamed is a controlled prop (`editingId`), so the close dialog's "Name it" can
  start a rename.
- The default star follows the name, so the tab's accessible name starts with the view's name.
- The status region is always mounted as a live region and is empty on a draft.
- The overflow test stubs `IntersectionObserver`, which is how MUI decides to show the scroll
  buttons, and finds them by their icons, since MUI gives them no role.

---

### Task 17: The tab menu and reordering

**Files:**

- Create: `packages/datatable/src/views/ViewTabMenu.tsx`
- Modify: `packages/datatable/src/views/ViewTabs.tsx`
- Test: `packages/datatable/src/views/ViewTabMenu.test.tsx`

- [x] **Step 1: Write the failing tests**

  - `opens on right-click`, `on a 500 ms long press`, `from the tab's menu button`.
  - `lists Rename, Duplicate, Set as default, Reset to column defaults, Close tab, Delete view, Move left, Move right`.
  - `hides Delete and Set as default on a draft`.
  - `shows Unset default on the default view`.
  - `reorders by drag`.
  - `disables Move left on the first tab and Move right on the last`.

- [x] **Step 2: Run** `vitest run --project @vt-labs/datatable src/views`. Expected: fail.

- [x] **Step 3: Implement.** Reuse the pointer handling from `ColumnOrdering`; if it does not
      factor out cleanly, say so in the commit and keep keyboard Move as the guaranteed path.

- [x] **Step 4: Run** the same. Expected: pass.

- [x] **Step 5: Commit**: `feat(datatable): add the view tab menu and tab reordering`.

**As built:**

- Drag does not factor out of `ColumnOrdering`: its drag state sits inline in that component, tied
  to column indexes. Tabs use the same native HTML5 drag events (`draggable`, `dragstart`,
  `dragover`, `drop`) and report `onMove(id, offset)`. Move left and Move right in the menu are the
  keyboard path.
- The menu opens three ways: right-click (at the pointer), a 500 ms press with the primary button,
  and a "View options" button after "+" that acts on the tab in front. The button sits outside the
  tablist because a tab cannot hold an interactive child (axe `nested-interactive`).
- `ViewTabs` takes `onMenuAction(id, action)` and `onMove(id, by)`. `ViewTabAction` lists the
  actions the owner runs (`duplicate`, `setDefault`, `unsetDefault`, `reset`, `close`, `delete`);
  Rename goes through `onEditingChange`.
- The menu restores focus itself after its exit transition, except after Rename, so MUI's focus
  restore does not blur the name field as it opens.
- The drag test was tightened after review: it drags both ways and drops a tab on itself, and the
  red run failed on the move callback rather than on the `draggable` attribute.

---

### Task 18: Close and delete dialogs

**Files:**

- Create: `packages/datatable/src/views/ViewDialogs.tsx` (on the existing `ConfirmDialog`)
- Test: `packages/datatable/src/views/ViewDialogs.test.tsx`

- [x] **Step 1: Write the failing tests**

  - `closes a named tab with no prompt`.
  - `asks before closing a draft, with Cancel, Name it and Discard`.
  - `Name it starts rename and closes nothing`.
  - `Discard closes the draft`.
  - `asks before deleting, then removes from the store and closes the tab`.
  - `keeps the tab when remove rejects, and shows the failure`.

- [x] **Step 2: Run** `vitest run --project @vt-labs/datatable src/views`. Expected: fail.

- [x] **Step 3: Implement.** If `ConfirmDialog` takes only two buttons, extend it internally; do not change its exported props.

- [x] **Step 4: Run** the same. Expected: pass.

- [x] **Step 5: Commit**: `feat(datatable): confirm closing an unnamed view and deleting a view`.

**As built:**

- `useViewDialogs({onClose, onRename, onRemove})` returns `requestClose`, `requestDelete` and the
  dialog node, so `DataTable` decides only where the dialog renders.
- `ConfirmDialog` became a thin wrapper over an internal `ConfirmDialogFrame` that takes a third
  button. The exported component and `DataTableConfirmProps` are unchanged.
- A rejected `remove` keeps the tab and the dialog open, re-enabled, and the body becomes the new
  label `deleteViewFailed` ("Could not delete the view. Try again."). The spec gives no wording for
  this, so it is one more label key beside the earlier extras.
- The Delete button reads `deleteView` ("Delete view") rather than a separate "Delete" key.
- The tab in front shows a close mark after its name. It is a mouse shortcut, `aria-hidden` and
  not focusable, because a tab cannot hold a button; the menu's Close tab is the keyboard path.

---

### Task 19: The "Saved views" menu

**Files:**

- Create: `packages/datatable/src/views/SavedViewsMenu.tsx`
- Test: `packages/datatable/src/views/SavedViewsMenu.test.tsx`

- [x] **Step 1: Write the failing tests**

  - `groups views into Not open and Open in tabs`.
  - `opens a not-open view in a new tab at the end and activates it`.
  - `activates an open view's tab`.
  - `filters both groups by a case-insensitive substring`.
  - `shows the no-match label when the search finds nothing`.
  - `lists drafts under Open in tabs`.

- [x] **Step 2: Run** `vitest run --project @vt-labs/datatable src/views`. Expected: fail.

- [x] **Step 3: Implement.**

- [x] **Step 4: Run** the same. Expected: pass.

- [x] **Step 5: Commit**: `feat(datatable): add the saved views menu`.

**As built:**

- A popover holding a search field and two lists of buttons, not an MUI `Menu`, because a menu's
  typeahead takes the keys meant for the search. The popover paper is a `dialog` named "Saved
  views", and each group is a `list` named by its subheader. An empty group is left out.
- `SavedViewsMenu` takes `views`, `tabs`, `onActivate(id)` and `onOpen(view)`. Where the new tab
  lands (at the end, active) is the device reducer's `open` action, already tested in Task 12.
- The search field takes focus with the `focusOnMount` ref, which moved out of `ExportMenu` into
  `src/focusOnMount.ts` now that it has two callers. The focus assertion was added after the
  implementation, so it passed on its first run.

---

### Task 20: Wire views into the table

**Files:**

- Modify: `packages/datatable/src/types.ts` (`views`, `viewStore` props), `packages/datatable/src/DataTable.tsx`, `packages/datatable/src/index.ts`, `packages/datatable/src/getInitialServerState.ts`, `packages/datatable/src/useTableServerState.ts`
- Test: `packages/datatable/src/DataTable.views.test.tsx` (create), `packages/datatable/src/index.test.ts`, `packages/datatable/src/getInitialServerState.test.ts`

- [x] **Step 1: Write the failing tests**

  - `index.test.ts`: type checks for `SavedView`, `SavedViewState`, `DataTableViewStore`; no new runtime exports.
  - `a tab switch applies the view in one commit and fires one request`.
  - `a tab switch resets to page 1, clears the selection and replaces the URL`.
  - `Reset to Default resets the active tab only`.
  - `keeps mirroring the live state into the #1 entry`.
  - `seeds the first query from the device record's active tab` (`views: true` option).
  - `renders as before when views is not set`.

- [x] **Step 2: Run** `vitest run --project @vt-labs/datatable src/DataTable.views.test.tsx src/index.test.ts src/getInitialServerState.test.ts`. Expected: fail.

- [x] **Step 3: Implement.**

- [x] **Step 4: Run** the same. Expected: pass.

- [x] **Step 5: Commit**: `feat(datatable): add saved views as tabs`.

**As built:**

- `useSavedViews` gained `remove(id)`, which the delete dialog awaits, and `dispatch` now hands the table the state in front whenever an action other than `update` changes it (a switch, a close, a reset). A duplicate shares the state it copied, so it applies nothing.
- `useDataTableState` takes `initialView`. With it, the server slices and the column layout start from the view; density, wrapping and grouping still come from the #1 entry. The mount sync of `onColumnOrderChange`/`onColumnVisibilityChange` reports the view's layout.
- New internal `views/useViewSync.ts` mirrors the live state into the tab in front and points the views' `apply` at the table, and `useViewPreferences` (in `useSavedViews.ts`) reads the #1 entry only when views are on. Both exist to keep `DataTable` under the cognitive-complexity limit. `views/SavedViewsBar.tsx` takes `null` and wires `ViewTabs`, `SavedViewsMenu` and `useViewDialogs` to the views. `ViewTabs` gained an internal `end` slot, which holds the saved views menu.
- `useUrlState` writes a change from a view switch as a replace.
- The toolbar's Reset to Default is unchanged; live sync carries the reset into the tab in front only.
- `getInitialServerState(..., {views: true})` reads the local store's default view, then the device record's active tab, both at page 1. A first visit falls back to the #1 entry, also at page 1. A remote store's default is not visible to it.
- `renders as before when views is not set` passed on its first run. It is a regression guard, so a red run was not possible. It failed once during the green run: the previous test's #1 entry was flushed on unmount after `afterEach` had cleared storage, which leaked an `ADMIN` filter into it. The file now clears storage in `beforeEach`. The test also asserts that a table without `views` never reads the saved-views or device-record key.

---

### Task 21: Saved view stories

**Files:**

- Create: `packages/datatable/src/views/SavedViews.stories.tsx`

- [x] **Step 1: Write the stories with `play` functions.**

  - `LocalStore`: create with +, rename by double-click, set a filter (status reads Saved),
    duplicate, set as default, close the named tab (no dialog), reopen it from the menu.
  - `CloseUnnamed`: + then close; the dialog; Name it; then Discard on another draft.
  - `DeleteView`: delete with confirmation; the view is gone from the menu.
  - `RemoteStoreFails`: a fake store that rejects once; "Not saved, retry"; retry; "Saved".
  - `WithUrlState`: an in-memory adapter; switch tabs and assert the address bar; a shared URL
    opens a new draft.
  - `KeyboardReorder`: Move right from the tab menu.

- [x] **Step 2: Run** `vitest run --project storybook src/views`. Expected: pass, axe clean in light and dark.

- [x] **Step 3: Commit**: `test(datatable): add saved view stories`.

**As built:**

- The six stories as planned. `WithUrlState` mounts the table again from an "Open a shared link"
  button to stand in for a page load, so the shared link and the switching share one story.
- The first run failed `CloseUnnamed` for a real bug: after "Name it" the rename field took
  focus, then the close dialog's restore-focus handed it back to the "View options" button.
  jsdom has no transition timing, so the unit test had not seen it. `useViewDialogs` now starts
  the rename from the dialog's `onExited` (a new internal `onExited` prop on
  `ConfirmDialogFrame`), and Cancel and Escape still restore focus. `ViewDialogs.test.tsx` now
  asserts the rename waits for the dialog to go (red first), and the story checks both focus
  paths.

---

### Task 22: Docs, changeset and roadmap for #2

**Files:**

- Create: `.changeset/datatable-saved-views.md` (`minor`)
- Modify: `packages/datatable/docs/api.md` (props `views`, `viewStore`; types; new labels), `packages/datatable/docs/recipes.md` (a backend `viewStore` with React Query; views with URL state), `packages/datatable/docs/gotchas.md` (Persistence: what a view holds and what stays device-wide; drafts never reach the store; last write wins; a remote default view arrives after the first render on a new device), `packages/datatable/README.md`, `docs/packages/datatable/roadmap.md` (row 2), `docs/roadmap.md`

- [x] **Step 1: Write.**

- [x] **Step 2: Run** `pnpm format:check` and `pnpm lint` through check-agent. Expected: clean.

- [x] **Step 3: Commit**: `docs(datatable): document saved views`.

**As built:**

- `api.md` has a Saved views section with the three public shapes, as built: `SavedView`
  carries `isDefault`, `SavedViewState` holds layout as preferences, and `save` may answer with
  a new `id`, which the table adopts. It states the default-flag behaviour: the table saves
  both the old and the new default, and the local store also clears the flag on every other
  view.
- The changeset lists all 31 label keys, the four beyond the spec (`viewName`, `moveTabLeft`,
  `moveTabRight`, `deleteViewFailed`) among them.
- The recipe is numbered 10 and covers both the React Query store and views with URL state.

---

# Phase C: Row detail panel (#9)

### Task 23: Index math, key rules and the page-crossing machine

**Files:**

- Create: `packages/datatable/src/rowDetail/rowDetailMath.ts`
- Test: `packages/datatable/src/rowDetail/rowDetailMath.test.ts`

**Interfaces:**

- Produces: `rowDetailIndex({pageIndex, pageSize, indexOnPage})`, `rowDetailTotal({manual, totalRows, filteredCount})`,
  `isStepKey(event): 'next' | 'previous' | null`, and a reducer
  `pageCrossing(state, event)` over `idle | pending(direction, fromPage, firstIdBefore) | settled`.

- [x] **Step 1: Write the failing tests**

  - `counts across pages`: page 2 of 25, third row, is 28.
  - `uses totalRows in server mode and the filtered count in client mode`.
  - `maps J and ArrowDown to next, K and ArrowUp to previous`.
  - `ignores keys with a modifier`.
  - `ignores keys from an input, textarea, select, contenteditable, slider or listbox`.
  - `settles to the first row on next when the page changed and the first id differs`.
  - `settles to the last row on previous`.
  - `stays pending while data still holds the old page` (placeholderData case).
  - `gives up after the timeout and re-enables navigation on the current row`.
  - `stays on the current row and disables next on an empty page or an error`.

- [x] **Step 2: Run** `vitest run --project @vt-labs/datatable src/rowDetail`. Expected: fail.

- [x] **Step 3: Implement.** Pure.

- [x] **Step 4: Run** the same. Expected: pass.

- [x] **Step 5: Commit**: `feat(datatable): add the row detail stepping rules`.

---

### Task 24: The row detail hook

**Files:**

- Create: `packages/datatable/src/rowDetail/useRowDetail.ts`
- Test: `packages/datatable/src/rowDetail/useRowDetail.test.tsx`

- [x] **Step 1: Write the failing tests**

  - `tracks the open row by id across a refetch that replaces every object`.
  - `keeps the last copy when a refetch drops the open row, with no index`.
  - `closes when the user changes filters, search or sort`.
  - `steps within the page`.
  - `crosses into the next page in client mode`.
  - `crosses into the next server page and opens its first row when data arrives`.
  - `disables prev and next while a page is pending`.
  - `warns once in development in server mode without getRowId`.

- [x] **Step 2: Run** `vitest run --project @vt-labs/datatable src/rowDetail`. Expected: fail.

- [x] **Step 3: Implement.**

- [x] **Step 4: Run** the same. Expected: pass.

- [x] **Step 5: Commit**: `feat(datatable): track the open detail row by id across pages`.

---

### Task 25: The panel

**Files:**

- Create: `packages/datatable/src/rowDetail/RowDetailPanel.tsx`
- Modify: `packages/datatable/src/i18n/labels.ts` (`rowDetail`, `rowDetailIndex`, `previousRow`, `nextRow`, `closeRowDetail`)
- Test: `packages/datatable/src/rowDetail/RowDetailPanel.test.tsx`

- [x] **Step 1: Write the failing tests**

  - `renders a temporary drawer on the right at 480 px`, `at the bottom at 50vh`.
  - `is full screen below the mobile breakpoint whatever the position`.
  - `shows the title, the index, prev, next and close, each labelled`.
  - `uses the primary column value as the title by default`.
  - `steps on J and K and closes on Escape`.
  - `does not step while typing in an input inside the panel`.
  - `shows progress while a page is pending`.

- [x] **Step 2: Run** `vitest run --project @vt-labs/datatable src/rowDetail`. Expected: fail.

- [x] **Step 3: Implement.** `variant="temporary"`, invisible backdrop, `disableRestoreFocus`.

- [x] **Step 4: Run** the same. Expected: pass.

- [x] **Step 5: Commit**: `feat(datatable): add the row detail panel`.

---

### Task 26: Wire the panel into rows, cards and actions

**Files:**

- Modify: `packages/datatable/src/types.ts` (`renderRowDetail`, `rowDetailPosition`, `rowDetailTitle`, `RowActionContext`, `RowAction.onClick`'s second argument), `packages/datatable/src/DataTable.tsx`, `packages/datatable/src/core/TableRow.tsx` (open from click, `tabIndex={-1}` and `aria-current` on the open row, highlight, `scrollIntoView`), `packages/datatable/src/mobile/CardItem.tsx` (tap to open, focus return), `packages/datatable/src/RowActionsMenu.tsx` (pass the context), `packages/datatable/src/index.ts`, `packages/datatable/src/views/useSavedViews.ts` (a tab switch closes the panel)
- Test: `packages/datatable/src/DataTable.rowDetail.test.tsx` (create), `packages/datatable/src/RowActionsMenu.test.tsx`, `packages/datatable/src/index.test.ts`

- [x] **Step 1: Write the failing tests**

  - `opens on a row click when onRowClick is not set`.
  - `leaves the click to onRowClick when both are set`.
  - `opens from a row action through context.openRowDetail`.
  - `a one-argument action handler still type-checks` (`expectTypeOf`).
  - `opens on a card tap when renderRowDetail is set and cardTapAction is unset`.
  - `returns focus to the row on close`, `to the card in card view`.
  - `marks the open row with aria-current and scrolls it into view on each step`.
  - `a tab switch closes the panel`.
  - `index.test.ts`: type checks for `RowActionContext`; the new props.

- [x] **Step 2: Run** `vitest run --project @vt-labs/datatable src/DataTable.rowDetail.test.tsx src/RowActionsMenu.test.tsx src/index.test.ts`. Expected: fail.

- [x] **Step 3: Implement.**

- [x] **Step 4: Run** the same. Expected: pass.

- [x] **Step 5: Commit**: `feat(datatable): open a row detail panel from rows, cards and actions`.

---

### Task 27: Row detail stories

**Files:**

- Create: `packages/datatable/src/rowDetail/RowDetail.stories.tsx`

- [x] **Step 1: Write the stories with `play` functions.**

  - `Right`: click a row; the panel shows "1 of N"; press J nine times then once more on a page of
    10; assert page 2 and "11 of N"; Escape; focus is on row 11.
  - `Bottom`: the same with `rowDetailPosition="bottom"`, fewer steps.
  - `ServerPaging`: a fake fetch with a 300 ms delay and `placeholderData`-style stale rows; next
    from the last row lands on page 2's first row; prev crosses back.
  - `FromRowAction`: an "Open" action calls `openRowDetail`.
  - `Mobile`: phone viewport; full screen; tap a card; close; focus on the card.
  - `FormInsidePanel`: a text field in the panel; typing J does not step.

- [x] **Step 2: Run** `vitest run --project storybook src/rowDetail`. Expected: pass, axe clean in light and dark.

- [x] **Step 3: Commit**: `test(datatable): add row detail stories`.

---

### Task 28: Docs, changeset, roadmap and close the plan

**Files:**

- Create: `.changeset/datatable-row-detail.md` (`major`: the second `RowAction.onClick` argument breaks direct callers and handlers with a second parameter of their own)
- Modify: `packages/datatable/docs/api.md` (props, `RowActionContext`, labels), `packages/datatable/docs/recipes.md` (triage with the panel and server paging; opening from an action), `packages/datatable/docs/gotchas.md` (pass `getRowId` in server mode; `onRowClick` wins the click; `keepPreviousData` and the pending state; focus return), `packages/datatable/README.md`, `docs/packages/datatable/roadmap.md` (row 9), `docs/roadmap.md` (backlog counts; the plan row to done)
- Move: `git mv docs/superpowers/plans/open/2026-11-30-datatable-views-url-detail.md docs/superpowers/plans/done/`

- [x] **Step 1: Write.**

- [x] **Step 2: Run** `pnpm validate:ci` through check-agent, and hand the branch to `lib-reviewer`
      and `api-surface-auditor`. Expected: green; the auditor reported minor for #3 and #2 and major for #9.

- [x] **Step 3: Commit**: `docs(datatable): document the row detail panel and close the plan`.
