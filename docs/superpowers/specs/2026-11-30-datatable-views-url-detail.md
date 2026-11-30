# `@vt-labs/datatable`: URL state, saved views, row detail panel

Approved in outline 2026-11-30; this file is the detailed design for review before any code.
Item numbers match [`../../packages/datatable/roadmap.md`](../../packages/datatable/roadmap.md).
The task plan is [`../plans/done/2026-11-30-datatable-views-url-detail.md`](../plans/done/2026-11-30-datatable-views-url-detail.md).

Three features, built in this order: #3 (URL state) first, because #2 (saved views) reuses its
serializer to decide which tab a URL belongs to; then #2; then #9 (row detail panel), which
touches neither. Each is opt-in, so a table that sets none of the new props renders and
behaves exactly as it does today.

**Revised at review, 2026-11-30.** The design is not tied to any router. The first draft shipped a
TanStack Router binding on its own subpath with the router as an optional peer; that is dropped.
The core keeps the router-agnostic `urlState` adapter, gains an optional `subscribe` for
back/forward, and ships one zero-dependency adapter over the History API. Wiring for TanStack
Router, React Router and Next.js lives in recipes as consumer-side code.

Everything the brief did not settle, and this file had to, is collected in
[Decisions not in the brief](#decisions-not-in-the-brief) at the end, and marked **[flagged]**
where it appears. Places where today's code disagrees with the brief are in
[Where the code disagrees with the brief](#where-the-code-disagrees-with-the-brief).

## Order and bump

| Order | #   | Feature                         | Size | Bump  | Depends on                                                    |
| :---: | --- | ------------------------------- | :--: | ----- | ------------------------------------------------------------- |
|   1   | 3   | Shareable state in the URL      |  L   | minor | #1 (done)                                                     |
|   2   | 2   | Saved views as tabs             |  XL  | minor | #3 (serializer), #1 (preferences)                             |
|   3   | 9   | Row detail panel with prev/next |  L   | major | nothing; the panel follows `row.id` by default, or `getRowId` |

All three add props, exports and label keys ([decision 0010](../../decisions/0010-new-label-key-is-a-minor.md)).
No new peer, no new entry point. #3 and #2 remove or narrow nothing, so each is a minor. #9 is a
major: `RowAction.onClick` gets a second argument, which breaks code that calls it directly and
handlers that take a second parameter of their own.
`.changeset/` already holds a pending major (`datatable-remove-dead-props.md`), so the next
release is 3.0.0. The minors for #3 and #2 and the major for #9 all fold into it, and the
changelog lists them under 3.0.0.

---

## Shared groundwork: applying a snapshot after mount

Today `useDataTableState` seeds its state **once**, on mount, from the persisted entry or the
`initial*` props, and every later change comes from the user. Back/forward (#3) and a tab switch
(#2) both need to replace the filters, search, sort, page and, for #2, the column layout of a
table that is already mounted. There is no path for that now.

Both features therefore share one internal addition: `applySnapshot(snapshot, {source})` on the
state hook. It sets every slice it is given in one commit, never resets `pageIndex` as a side
effect (the snapshot carries its own), and emits `onServerStateChange` once. It is internal; it
is not exported and not a prop. The `source` tells the URL writer not to echo the change back
into history (`'url'`) or to replace rather than push (`'view'`).

---

## 1. Shareable state in the URL (#3)

**Goal:** a filtered, sorted, paged list is a link. Copying the address bar and opening it
elsewhere shows the same rows; back and forward step through what the user did.

### Proposed API

```ts
/** The table's only contact with a router. The table never imports one. */
export interface DataTableUrlState {
  /**
   * The current search params. Called on mount, when `subscribe` reports a change, and when
   * this object's identity changes.
   */
  read(): URLSearchParams;
  /**
   * Write new params. `params` is the full search string: whatever `read()` returned, with
   * the table's own keys replaced or removed. `replace: true` means "do not add a history entry".
   */
  write(params: URLSearchParams, options: {replace: boolean}): void;
  /**
   * Optional. Call `listener` whenever the URL changes from outside the table (back, forward,
   * a link). Return an unsubscribe function. Without it, the table only notices a change
   * when it receives a new adapter object.
   */
  subscribe?(listener: () => void): () => void;
}

interface DataTableProps<TData> {
  /**
   * Keep filters, search, sort, page and page size in the URL. Column layout never goes
   * there. Pass `useBrowserUrlState()` when nothing else owns the URL, or wrap your router
   * (see recipes).
   */
  urlState?: DataTableUrlState;
}

/**
 * A `DataTableUrlState` over `window.history` and `popstate`. No dependencies. Safe to call
 * during a server render: it touches `window` only on the client, after hydration.
 */
export function useBrowserUrlState(): DataTableUrlState;

export interface TableSearchOptions<TData extends RowData> {
  /** The same columns the table gets. Only filterable columns with a `filterConfig.type` get a key. */
  readonly columns: readonly DataTableColumnDef<TData>[];
  /** What "unchanged" means: a value equal to its default is left out of the URL. */
  readonly defaults?: {
    readonly sorting?: SortingState;
    readonly pageSize?: number;
  };
}

export interface ParsedTableSearch {
  /** Only the slices the params actually set. A missing key is absent here, not defaulted. */
  readonly state: Partial<ServerTableState>;
  /** Keys whose value was the "kept locally" marker; the caller fills them from storage or a view. */
  readonly keptLocal: readonly string[];
  /** Keys that were present but unreadable, and why. Never thrown. */
  readonly ignored: readonly {readonly key: string; readonly reason: string}[];
}

/** State to params. Pure; no `window`, no router. */
export function serializeTableSearch<TData extends RowData>(
  state: Partial<ServerTableState>,
  options: TableSearchOptions<TData>,
): URLSearchParams;

/** Params to state. Pure, total: any input returns a result, nothing throws. */
export function parseTableSearch<TData extends RowData>(
  params: URLSearchParams,
  options: TableSearchOptions<TData>,
): ParsedTableSearch;
```

Everything above is exported from the root entry. There is no router binding and no router
peer: the package imports no router, and the docs show the few lines that wrap one.

### The built-in adapter

`useBrowserUrlState()` is for an app where no router owns the URL, and is the reference for
anyone writing their own adapter.

- `read()` returns `new URLSearchParams(window.location.search)`.
- `write(params, {replace})` calls `history.replaceState` or `history.pushState` with the same
  path and hash and the new search, keeping `history.state`.
- `subscribe(listener)` listens to `popstate`. `pushState` and `replaceState` do not fire it, so
  the table's own writes never echo back.
- **SSR.** The module touches nothing at import. The hook uses `useSyncExternalStore` with a
  server snapshot, so during a server render and the hydration pass it returns an adapter whose
  `read()` is empty and whose `write` and `subscribe` are no-ops. After hydration it returns the
  real adapter (a new identity), and the table re-reads the URL then. The cost: on an SSR page a
  URL with state renders defaults first and applies the URL one commit later, which is one extra
  `onServerStateChange` on load. An app that wants the first render right passes the request's
  search to `getInitialServerState` on the server and uses its router's adapter (see recipes).
- It only sees changes that come through `popstate` or through the table. If a router also
  pushes to history, use that router's adapter instead; the two would not see each other's
  writes until the next back or forward.

### The URL format

Short keys, readable values, and nothing at its default.

| Slice           | Key                  | Example                 | Left out when                  |
| --------------- | -------------------- | ----------------------- | ------------------------------ |
| Global search   | `q`                  | `q=acme`                | empty                          |
| Sort            | `sort`               | `sort=-created,name`    | equal to the default sort      |
| Page            | `page`               | `page=2` (1-based)      | page 1                         |
| Page size       | `size` **[flagged]** | `size=50`               | equal to the default page size |
| A column filter | the column id        | `status=pending,failed` | no filter on that column       |

`sort`: comma-separated column ids, a leading `-` for descending, in priority order.

Column filters are encoded by the column's `filterConfig.type`:

| Type      | Value shape in state   | In the URL                                                |
| --------- | ---------------------- | --------------------------------------------------------- |
| `text`    | string                 | the string                                                |
| `select`  | one value or an array  | comma-joined; `,` and `\` escaped as `\,` `\\`            |
| `boolean` | boolean                | `true` / `false`                                          |
| `number`  | number or `[min, max]` | `10`, `10..50`, `10..`, `..50`                            |
| `date`    | string or `{from, to}` | `2026-11-30`, `2026-11-01..2026-11-30`, open ends allowed |
| `custom`  | anything JSON-safe     | JSON                                                      |

A `select` token is mapped back through the column's `options` so a numeric or boolean option
value round-trips as its own type; a token that matches no option is dropped and reported in
`ignored`. A `custom` value that is not JSON-serializable is not written (it stays local, see
the cap below).

**Keys the table owns:** `q`, `sort`, `page`, `size` and the id of every filterable column. On
write, every other param in `read()` is passed through untouched, so the app's own params
(`?tab=billing`) survive. A column whose id collides with a reserved key (`q`, `sort`, `page`,
`size`) is left out of the URL and gets a one-time dev warning **[flagged]**; its filter still
works and persists as today.

**One table per URL [flagged].** There is no key prefix. Two URL-synced tables on one page would
fight over `q` and `page`. A `urlState.prefix` option is a later minor if anyone needs it.

### The length cap

Each value is capped at 200 characters **[flagged: the brief says "capped" without a number]**.
A longer value is written as the marker `~`, meaning "this filter is set, but kept on this
device". On load, a `~` resolves to the same slice from the active view (#2) or the stored entry
(#1); if neither has it, the filter is dropped. A literal value starting with `~` is written
`\~`. The cap applies per value, not to the whole URL.

### Precedence on load

For each of filters, search, sort, page size and page:

1. **The URL**, if it holds any key the table owns. In that case a key that is missing means its
   default, not "fall through": a link to `?status=pending` shows only that filter, even if the
   recipient's stored entry holds a search. A `~` falls through for that one slice.
2. **The default saved view** (#2), when views are on and the URL holds none of the table's keys.
3. **Stored preferences** (#1, `dataTableState_<tableId>`).
4. **Column defaults** and the `initial*` props.

Column layout, density, wrap and grouping never come from the URL; they follow steps 2 to 4.

On mount the table writes the resolved state back with `replace: true`, so a URL that held
defaults or unreadable params is normalised without adding a history entry.

### History

| Change                                      | Write           |
| ------------------------------------------- | --------------- |
| Page, page size, a filter, sort, clear-all  | push            |
| Search text only                            | replace         |
| A tab switch (#2)                           | replace         |
| Normalising on mount                        | replace         |
| State applied _from_ the URL (back/forward) | no write at all |

Search is already debounced 300 ms by `GlobalSearch` before it reaches table state, so the URL
needs no debounce of its own; typing "acme" writes once, as a replace. A filter change that also
resets the page to 1 is one push, not two, because both land in one commit.

### Back and forward

Back and forward reach the table through the adapter's optional `subscribe`. The table
subscribes on mount and unsubscribes on unmount or when the adapter changes. On each call it
runs `read()`, compares the result with the last search string it wrote or applied, and if they
differ applies the parsed state through `applySnapshot`. The echo check makes a listener that
also fires for the table's own writes harmless.

The table **also** re-reads when the `urlState` object's identity changes. That fallback stays,
for two reasons:

1. Hook-based routers have no subscription to offer. React Router's `useSearchParams` and
   Next.js's `useSearchParams` re-render the component with new params; an adapter built in that
   render is a new object, and identity is how the table hears about it. Their recipes leave
   `subscribe` out.
2. `useBrowserUrlState` itself hands over a new adapter after hydration (see above).

An adapter with both a `subscribe` and a changing identity is read on both signals; the echo
check makes the second one a no-op.

Applying a URL state does not clear the selection unless the page changed (server mode already
clears it on a page change).

### Unreadable input

`parseTableSearch` never throws. A key it cannot read (an unknown sort column, `page=abc`,
`page=0`, a select token with no option, broken JSON) is skipped and listed in `ignored`. The
table logs each distinct `key + reason` once per mount with `console.warn` in development
(`isDevelopment()`) and stays silent in production. A `page` past the last page is not an
error: the existing `useLastPageWithRows` pulls it back once the server reports the total.

### Interaction with server state

`onServerStateChange` still fires once on mount, now with the URL-resolved state, and then on
every change. A back/forward step is a change like any other: one emit, one fetch.

`getInitialServerState` and `useTableServerState` let a page seed its query before the table
mounts, so the first request is the right one. Today both read only localStorage, so with
`urlState` on they would seed from storage while the table emits from the URL: two requests, the
first wasted. They gain an options bag:

```ts
export function getInitialServerState<TData extends RowData>(
  tableId: string | undefined,
  defaults: Partial<ServerTableState>,
  options?: {
    /** Read the URL the same way the table will. */
    readonly search?: URLSearchParams;
    /** Needed to parse filters from `search`. */
    readonly columns?: readonly DataTableColumnDef<TData>[];
  },
): ServerTableState;
```

`useTableServerState(tableId, options)` takes the same two fields on its existing options object.
Both are additive. With views on, the seed also has to know the default view; it reads the
local view store's default when no `viewStore` is given, and cannot know a remote store's
default synchronously (see [Risks](#risks)).

### Tests and stories

- Unit: every filter type round-trips; defaults are left out; reserved-key collision; the cap
  and `~`; escaping; every `ignored` reason; unknown params pass through; `parse` of random
  junk never throws (a small table-driven fuzz).
- Hook: precedence rows 1 to 4; push versus replace per row of the history table; echo
  suppression; a `subscribe` notification applies state; an adapter identity change applies
  state; one `onServerStateChange` per step; unsubscribe on unmount and on adapter change.
- `useBrowserUrlState`: push and replace keep path, hash and `history.state`; `popstate`
  notifies; importing the module and rendering on the server never touch `window`; after
  hydration the URL is applied.
- Story `DataTable/URL state`: an in-memory adapter with a visible address bar and Back/Forward
  buttons. `play` filters, pages, searches, goes back, and asserts the rows and the bar.
- Story `DataTable/URL state/Browser`: `useBrowserUrlState` against the story iframe's real
  history; `play` filters, calls `history.back()`, and asserts the rows.
- `index.test.ts`: the new exports in `PUBLIC_API`; the root graph still reaches no router.

### Changeset

`minor`: "Tables can keep their filters, search, sort and page in the URL. Pass `urlState`:
`useBrowserUrlState()` works with the browser's history and no router, and the docs show how to
wrap TanStack Router, React Router or Next.js in a few lines. `serializeTableSearch` /
`parseTableSearch` are exported for adapters of your own. `getInitialServerState` and
`useTableServerState` accept the URL so the first request matches."

---

## 2. Saved views as tabs (#2)

**Goal:** the filters, sort and layout a user keeps coming back to are one click away, and they
can hold several at once, like browser tabs.

### Proposed API

```ts
interface DataTableProps<TData> {
  /** Show the view tabs above the toolbar. Requires `tableId`. */
  views?: boolean;
  /** Where views are kept. Defaults to localStorage under `tableId`. */
  viewStore?: DataTableViewStore;
}

export interface SavedView {
  readonly id: string;
  readonly name: string;
  /** At most one view per table is the default; the table enforces it. */
  readonly isDefault: boolean;
  readonly state: SavedViewState;
}

/** Plain JSON. Safe to store as-is in a database column. */
export interface SavedViewState {
  readonly version: 1;
  readonly sorting: SortingState;
  readonly columnFilters: ColumnFiltersState;
  readonly globalFilter: string;
  readonly pageSize: number;
  /** Layout as preferences: only what differs from the column defaults, as in #1. */
  readonly columnOrder?: ColumnOrderState;
  readonly columnVisibility?: ColumnVisibilityState;
  readonly columnSizing?: Record<string, number>;
  readonly columnPinning?: ColumnPinningState;
}

export interface DataTableViewStore {
  list(tableId: string): Promise<SavedView[]>;
  /** Create or update by `id`. Resolve with the stored view; its `id` may differ, and the table adopts it. */
  save(tableId: string, view: SavedView): Promise<SavedView>;
  remove(tableId: string, viewId: string): Promise<void>;
}
```

`views` without `tableId` is ignored with a dev warning **[flagged]**: there is nothing to key
the store by. A view never holds the page number or the selection. Density, wrap cells and
grouping are not in a view **[flagged]**; they stay device-wide in the #1 entry.

New label keys, each with an English default: `viewsTabList` (aria), `untitledView`,
`newView`, `savedViews`, `searchViews`, `viewsNotOpen`, `viewsOpenInTabs`, `viewMenu`,
`renameView`, `duplicateView`, `duplicateViewName(name)` ("{name} copy"), `setDefaultView`,
`unsetDefaultView`, `defaultView` (aria for the star), `resetViewToDefaults`, `closeTab`,
`deleteView`, `viewSaved`, `viewSaving`, `viewSaveFailed` ("Not saved, retry"),
`closeUnnamedTitle(name)`, `closeUnnamedBody`, `nameIt`, `discard`, `cancel`,
`deleteViewTitle(name)`, `deleteViewBody`, `noViewsFound`.

### Behaviour

- **The strip** sits above the toolbar: tabs, then **+**, then the save indicator, then the
  "Saved views" menu button at the right edge. It scrolls horizontally when the tabs overflow
  (MUI `Tabs variant="scrollable"`). The active tab drives the table; the others are dormant.
- **+** opens a tab named "Untitled view" on the column defaults (no filters, default sort,
  default page size, default layout).
- **Unnamed tabs are drafts [flagged].** A tab opened with **+** has no name until the user gives
  it one. Drafts live only on this device and are never sent to `viewStore`; stored views are
  always named. Naming a draft saves it. This is what makes "closing an unnamed tab loses it"
  true for a remote store as well as the local one.
- **Rename** by double-clicking a tab, or from its menu. The tab turns into a text field; Enter
  or blur commits, Escape cancels, an empty name is rejected (stays in edit).
- **The tab menu** opens on right-click, long press (500 ms) **[flagged: duration]**, or the
  tab's own menu button for keyboard users **[flagged]**. Items: Rename, Duplicate, Set as default
  (a star; the active default shows "Unset default"), Reset to column defaults, Close tab, Delete
  view. Delete and Set as default are hidden on a draft **[flagged]**.
- **Duplicate** opens the copy in a new tab right after the original, named "{name} copy", and
  saves it at once. A duplicate of a draft is a draft.
- **Set as default** makes that view the default and clears the flag on any other, saving both.
- **Reset to column defaults** resets that tab's state, which then autosaves.
- **Autosave.** Any change on the active tab updates its view. localStorage writes happen at
  once; `viewStore.save` is debounced 800 ms **[flagged]** and flushed on tab switch, on close
  and on unmount. The indicator reads "Saved", "Saving…" while a save is in flight, or
  "Not saved, retry" as a button after a rejection; clicking it retries. Drafts show no indicator.
- **Close a named tab:** immediate, no prompt. The view stays saved and is listed under "Not
  open".
- **Close a draft:** a dialog. Title "Close and discard "Untitled view"?", body "This view was
  never named, so its filters and layout will be lost.", buttons Cancel, Name it, Discard.
  Name it puts the tab into rename and closes nothing.
- **Delete view** asks first (title "Delete "{name}"?", body saying it is removed for good,
  buttons Cancel and Delete), then calls `remove` and closes the tab.
- **Closing the last tab** leaves one tab, a draft on the column defaults.
- **The "Saved views" menu** has a search box and two groups. "Not open": stored views with no
  tab; clicking one opens it in a new tab at the end and makes it active. "Open in tabs": a click
  activates that tab. Drafts are listed under "Open in tabs". Matching is a case-insensitive
  substring of the name.
- **Reorder** by dragging a tab (pointer) or with the tab menu's keyboard-friendly equivalents
  **[flagged: the brief only says drag; "Move left" / "Move right" items give keyboard users the
  same thing without a drag-and-drop dependency]**. Drag uses the same pointer handling the
  column reordering already uses; no new dependency.
- **Switching tabs** resets to page 1, clears the selection, closes the row detail panel (#9)
  and replaces (not pushes) the URL.
- **Stale columns.** A view naming a column that no longer exists has that column dropped from
  every slice when it loads, using `dropStaleColumns` from #1. The cleaned state is saved back
  on the next change, not on load **[flagged]**, so loading a view never writes.
- **"Reset to Default"** in the toolbar resets the active tab, not every tab.

### Storage

Two localStorage records, both private to the package (neither key is exported):

- `dataTableViews_<tableId>`, the **device record**: `{version: 1, tabs: [{id, name | null,
  state}], activeId}`. Open tabs, their order, which is active, and a copy of each open tab's
  state. Drafts live only here. The cache lets the table render the right tab synchronously on
  mount, even with a remote store, and reconcile once `list()` resolves.
- `dataTableSavedViews_<tableId>`, the **default store's** data when no `viewStore` is passed.
  The built-in store implements `DataTableViewStore` over this key; it is not exported
  **[flagged]**.

The #1 entry (`dataTableState_<tableId>`) keeps mirroring the live state as it does today, so
switching `views` off later falls back to whatever the user last saw.

Ids are created on the client with `crypto.randomUUID()`. A store may answer `save` with a
different id; the table replaces its id in the device record and in any later call.

Reconciling after `list()`: an open tab whose view no longer exists on the server is kept as a
draft, under its old name, so the user loses nothing; a named view changed elsewhere replaces
the cached copy unless the tab has unsaved local changes, in which case the local copy wins and
is saved (last write wins, see [Risks](#risks)).

### Which tab is active on load

1. If the URL holds the table's keys (#3): the open tab whose state, serialized with
   `serializeTableSearch` with the page left out, equals the URL's. This is the reuse of #3's
   serializer. If none matches, a new draft opens with the URL's filters, search, sort and
   size on top of the current tab's layout.
2. Else the default view, opening a tab for it if none is open.
3. Else the last active tab from the device record.
4. Else, on the very first visit with views on, one draft seeded from the #1 stored
   preferences, not the column defaults **[flagged]**, so turning views on does not wipe the
   layout a user already arranged.

### Interaction with preferences (#1) and server state

- `useTableStatePersistence` keeps writing the #1 entry; the view layer sits beside it and
  reads the live state through the same hook. It never writes the #1 entry itself.
- A tab switch goes through `applySnapshot` with `source: 'view'`: one commit, one
  `onServerStateChange`, one fetch.
- `getInitialServerState` / `useTableServerState` gain `views?: boolean` in their options, so
  the page's seed reads the device record's active tab the same way the table will.

### Tests and stories

- Unit (pure): the device record reducer (open, close, close last, duplicate position, reorder,
  activate, adopt id), draft rules, default flag exclusivity, stale-column drop, the load
  resolution order 1 to 4, reconcile after `list()`.
- Hook: autosave debounce and flush, retry after rejection, the indicator's three states.
- Component (stories with `play`): `DataTable/Saved views` with the local store: create, rename
  by double-click, duplicate, set default, close named (no prompt), close draft (dialog, each
  button), delete (dialog), search the menu, open from "Not open", jump from "Open in tabs",
  reorder by keyboard, last-tab close. A second story with a fake remote store that rejects
  once, to show "Not saved, retry". A third with `urlState` to show tab matching.
- Every story passes the axe gate. The tab strip is an ARIA `tablist`; the menus are MUI
  `Menu`s; the dialog is an MUI `Dialog` with a labelled title.

### Changeset

`minor`: "Saved views. Set `views` (with `tableId`) to give the table browser-style tabs, each
holding its own filters, search, sort, page size and column layout. Views autosave to
localStorage, or pass `viewStore` to keep them on your backend."

---

## 3. Row detail panel with prev/next (#9)

**Goal:** triage a list without leaving it: open a row beside the table, step through rows with
J/K, close with Esc, and the table is exactly where it was.

Built into the table, not as a separate package; [decision 0014](../../decisions/0014-datatable-row-detail-inside-the-table.md)
records why.

### Proposed API

```ts
interface DataTableProps<TData> {
  /** Turns on the detail panel. Gets the row's record, as `renderMobileCard` does. */
  renderRowDetail?: (row: TData) => ReactNode;
  /** Where the panel opens on a wide screen. On phones it is always full screen. Default `'right'`. */
  rowDetailPosition?: 'right' | 'bottom';
  /** The panel's heading. Default: the row's value in the primary column (the card title). */
  rowDetailTitle?: (row: TData) => ReactNode;
}

export interface RowActionContext {
  /** Open the detail panel on this row. A no-op when `renderRowDetail` is not set. */
  openRowDetail(): void;
}

export interface RowAction<TData> {
  // changed: a second, optional-to-use argument
  readonly onClick: (row: TData, context: RowActionContext) => void | Promise<void>;
}
```

Adding a parameter to a callback the consumer supplies is not breaking: a handler that takes
one argument still type-checks. New label keys: `rowDetail` (the panel's accessible name),
`rowDetailIndex(index, total)` ("12 of 248"), `previousRow`, `nextRow`, `closeRowDetail`.
"Every string is a prop with an English default" is met through `labels`, as every other string
in the table is, rather than five new props **[flagged]**.

### Opening it

- **Row click** opens the panel when `renderRowDetail` is set and `onRowClick` is not. When both
  are set, `onRowClick` keeps the click and the panel opens only from an action **[flagged]**;
  this keeps today's behaviour for every table that already handles clicks. The existing
  `expandTrigger: 'row'` path still runs first.
- **A row action** calls `context.openRowDetail()`.
- **A card tap** opens it when `cardTapAction` resolves to `'open'`. With `renderRowDetail` set
  and `cardTapAction` unset, it resolves to `'open'`, the same rule `onRowClick` already follows
  **[flagged]**.
- The open row is not in the URL and there is no controlled `open` prop **[flagged]**; both are
  later minors if asked for.

### The panel

- An MUI `Drawer`, `variant="temporary"`, anchored right (480 px wide) or bottom (50 vh tall)
  **[flagged: sizes]**, with an invisible backdrop so the table stays visible. Temporary gives the
  focus trap and Escape for free.
- Below `mobileBreakpoint` it is full screen whatever `rowDetailPosition` says.
- Header: the title, the index "12 of 248", previous and next icon buttons, close. Body: the
  consumer's `renderRowDetail(row)`, scrollable.
- **Index:** `pageIndex * pageSize + indexOnPage + 1` of `totalRows` in server mode, or of the
  filtered row count in client mode. Sorting and filters apply; the panel walks the list as the
  user sees it.
- **Keys** (while focus is in the panel): J or ArrowDown is next, K or ArrowUp is previous, Esc
  closes. Ignored when a modifier is held, or when the event comes from an input, textarea,
  select, contenteditable, or a control that uses arrows itself (a slider, a listbox)
  **[flagged]**, so a form inside the panel keeps working.
- **Focus:** moves into the panel on open (its heading). On close it returns to the row's
  element, not to whatever was focused before. That needs the row to be focusable: the open row
  gets `tabIndex={-1}` **[flagged]**, which makes it a focus target without adding it to the tab
  order. The Drawer's own `disableRestoreFocus` is set so it does not fight this. In card view,
  focus returns to the card.
- **Highlight:** the open row has `aria-current="true"` and a `selected`-style background from
  theme tokens (`action.selected`), distinct from checkbox selection, and is scrolled into view
  with `scrollIntoView({block: 'nearest'})` on every step.
- **Identity:** the panel tracks the open row by row id (`getRowId`, falling back to the index id
  react-table assigns). A refetch that replaces every row object keeps the panel on the same
  record. Without `getRowId`, server mode ids are indexes, so a refetch that reorders rows can
  move the panel; a dev warning says to pass `getRowId` **[flagged]**.

### Crossing a page boundary

- **Client mode:** next on the last row of the page calls `nextPage()` and opens the first row of
  the new page; previous on the first row goes to the last row of the previous page.
- **Server mode:** next on the last row sets `pageIndex + 1` and records a pending direction. The
  page fetches as usual through `onServerStateChange`. While pending, prev/next are disabled and
  the panel keeps showing the current row with a small progress bar. When `data` changes and
  `loading` is false, the panel opens the first row (or the last, for previous) of the new data.
- If the new page comes back empty, or `error` is set, the panel stays on the last row it had,
  next is disabled, and the table's own error or empty state shows as usual.
- At the very first or last row of the list, the button is disabled, not hidden.

### When the open row goes away

- A refetch (no state change by the user) that no longer contains the open id: the panel keeps
  the last copy of the record it rendered, so a background refresh does not slam it shut. The
  index shows "-" **[flagged]**.
- A user change to filters, search, sort or a tab switch: the panel closes.

### Tests and stories

- Unit: index math for both modes; the key handler's ignore rules; the pending-page state
  machine (next, data arrives, opens first; error; empty page; prev into the previous page).
- Stories with `play`: `DataTable/Row detail` right and bottom, client mode: open by row click,
  J/K through the page into page 2, Esc closes, focus is back on the row, the row is highlighted.
  A server-mode story with a fake fetch and delay: next on row 10 of page 1 lands on row 1 of
  page 2. A row-action story. A mobile viewport story: full screen. Each passes axe.

### Changeset

`major`: "Row detail panel. Pass `renderRowDetail` to open a row in a side or bottom drawer from a
row click or a row action, step through rows with J/K or the arrow keys (across pages, including
server-side ones), and close with Esc. Row actions' `onClick` now receives a second argument with
`openRowDetail()`."

---

## Where the code disagrees with the brief

These are not resolved silently; each needs a reviewer's eye before the plan starts.

1. **State is seeded once.** The brief's back/forward and tab switching assume the table can take
   a new state after mount. `useDataTableState` has no such path. The plan adds an internal
   `applySnapshot` (no public surface). It is the riskiest internal change here, because every
   slice's `onChange` currently assumes it is user-driven (filter changes reset the page, for one).
2. **The seeding helpers read only localStorage.** The brief puts the URL and the default view
   above stored preferences, but `getInitialServerState` and `useTableServerState` would still
   seed a page's first query from storage, so the first request would be wrong and a second
   would follow. The spec widens both (additive options). Without that, "URL first" holds for
   the table but not for the page's first fetch.
3. **Rows are not focusable.** "Focus returns to the row on close" has nothing to land on today;
   `TableRow` has no `tabIndex` and keyboard navigation (#7) is not built. The spec puts
   `tabIndex={-1}` on the open row only. If #7 lands later with a roving tabindex, this folds into
   it.
4. **A page number needs a page size.** The brief lists filters, search, sort and page for the
   URL. A shared `page=3` means different rows at 25 and at 50 per page, so the spec adds `size`.
   Drop it and links to page 2+ are only right for recipients on the same page size.
5. **The plans README says Claude never runs git**, while `CLAUDE.md` says agents commit their
   own work. This plan follows `CLAUDE.md`, and the README line should be reconciled separately.

## Risks

- **URL × views × preferences.** Three sources now claim the same state. The precedence above is
  deterministic, but the user-visible edges are: opening a shared link creates a new draft tab
  when no tab matches it, which can surprise someone who expected their current tab to change;
  and back after "filter, then switch tab" applies the old tab's URL to the new tab, because the
  URL carries no view id. A `view` param would fix the second and is a deliberate follow-up, not
  part of this plan. The #1 entry mirrors whichever tab is active, so turning `views` off restores
  the last tab seen rather than a "global" state.
- **A remote store's default view cannot seed synchronously.** With `viewStore` set, the first
  render uses the device record's cache; on a new device (no cache) it renders the #1 or column
  defaults, fetches, then switches to the default view when `list()` resolves: one extra
  request on first visit per device. The seeding helpers cannot avoid it without awaiting the
  store, which would make them async (a breaking change for `useTableServerState`).
- **Concurrent edits** to the same view from two devices are last-write-wins. There is no
  version field in `SavedView` for optimistic locking; adding one later is additive.
- **Next-page fetch from the panel.** The panel waits on `data` changing and `loading` going false.
  A consumer that never sets `loading`, or that keeps the old page's `data` while fetching (React
  Query's `placeholderData: keepPreviousData`, which the recipes recommend), makes "new data
  arrived" ambiguous. The plan keys on `pageIndex` having changed **and** the first row id of
  `data` differing from the old page's, with a timeout fallback that re-enables navigation. A
  page that legitimately repeats its first row (unstable sort on the server) would look like
  "not arrived yet" until the timeout. This deserves its own story.
- **Server-mode ids without `getRowId`** are indexes, so the panel's "track by id" degrades to
  "track by position" after a refetch. Dev warning only; not enforced.
- **Routers that own the search string.** A router that validates or reshapes search params
  (TanStack Router's `validateSearch`, a schema in any router) can strip the table's keys, and
  some re-stringify values (TanStack Router turns `10` into a number and quotes strings by
  default). The adapter must read and write the raw search string; the recipes do, and
  gotchas.md tells consumers to let the table's keys pass through their validation. Commas show
  as `%2C` in some browsers' address bars.
- **Adapters are consumer code now.** With no shipped binding, each app writes its five to ten
  lines from a recipe, and a router's breaking change lands in the app, not in a release of this
  package. The recipes are not type-checked against any router, so they can drift.
- **Two writers on one history.** `useBrowserUrlState` alongside a router that also pushes
  entries means neither sees the other's changes until back or forward. Documented: one owner of
  the URL.
- **SSR with the browser adapter** renders defaults, then applies the URL after hydration: one
  extra commit and one extra `onServerStateChange` on load.
- **Bundle cost.** The tab strip, its menus and dialogs, and the drawer add code to every
  consumer's root entry, even with the features off, because they ship in the main bundle. Lazy
  loading is possible but not planned; the size is measured in the plan's last task of each phase.

## Decisions not in the brief

Each of these was decided here and is open to change in review.

**URL state (#3)**

1. A `size` key for page size (see disagreement 4).
2. `page` is 1-based in the URL.
3. Filter keys are the bare column id; `q`, `sort`, `page`, `size` are reserved; a colliding column
   stays out of the URL with a dev warning.
4. No key prefix: one URL-synced table per page.
5. The cap is 200 characters per value; the overflow marker is `~`, escaped as `\~`.
6. A URL with any of the table's keys is authoritative for every slice: missing keys mean default.
7. Unknown params are passed through on write.
8. Back/forward through the adapter's optional `subscribe`; the identity re-read stays as a
   fallback for hook-based routers and for the browser adapter's hydration (changed at review).
9. Search writes replace without an extra debounce (GlobalSearch's 300 ms already applies).
10. Normalising the URL on mount is a replace.
11. `parseTableSearch` returns `{state, keptLocal, ignored}` rather than state alone.
12. The seeding helpers gain `search` / `columns` / `views` options.
13. One built-in adapter, `useBrowserUrlState`, exported from the root. No router binding and no
    router peer (dropped at review, 2026-11-30); router wiring is recipe code.

**Saved views (#2)**

14. `views` is a boolean and requires `tableId`; without it, a dev warning and no tabs.
15. Unnamed tabs are device-local drafts, never sent to the store; stored views are always named.
16. Drafts cannot be deleted (only closed) or made default.
17. Duplicate is named "{name} copy" and saves at once.
18. Ids are `crypto.randomUUID()` on the client; the store may return a different one.
19. Backend saves debounce 800 ms and flush on switch, close and unmount.
20. Density, wrap cells and grouping stay device-wide, not per view.
21. A tab switch resets to page 1, clears selection, closes the detail panel, and replaces the URL.
22. Load order: URL match, default view, last active tab, then a first draft seeded from #1.
23. A URL that matches no tab opens a new draft on the current layout.
24. The default store and both storage keys are private.
25. A view deleted elsewhere stays open as a draft.
26. Long press is 500 ms; the tab also has a menu button, and the menu has Move left / Move right.
27. Stale columns are dropped on load but saved only on the next change.

**Row detail panel (#9)**

28. Inside the table (decision 0014).
29. `renderRowDetail` gets `TData`, not the react-table `Row`.
30. `rowDetailTitle` prop, defaulting to the primary column's value.
31. Strings go through `labels`, not new props.
32. When `onRowClick` is also set, a row click goes to `onRowClick`, not the panel.
33. `cardTapAction` resolves to `'open'` when `renderRowDetail` is set.
34. Row actions get `context.openRowDetail()` as a second argument.
35. Drawer sizes: 480 px right, 50 vh bottom; invisible backdrop.
36. The open row gets `tabIndex={-1}` and `aria-current`.
37. J/K and arrows are ignored inside editable controls and with modifiers.
38. A refetch that drops the open row keeps the last copy and shows "-" for the index; a user
    state change closes the panel.
39. No URL param for the open row and no controlled `open` prop.
40. A dev warning in server mode when `getRowId` is missing.
