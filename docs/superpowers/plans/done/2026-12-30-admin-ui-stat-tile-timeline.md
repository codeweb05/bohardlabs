# @vt-labs/admin-ui: Stat Tile and Timeline Plan

**Goal:** The first release of `@vt-labs/admin-ui`, holding the two pieces promptiva's admin
web app asked for on 2026-12-30: a stat tile that doubles as a filter toggle, and a
day-grouped, cursor-paged timeline.

**Decision:** [0015](../../../decisions/0015-admin-ui-starts-with-tiles-and-timeline.md).

**Tech Stack:** React 19, MUI 9, Vite lib mode, Vitest + jsdom, Storybook 10.

**Phase limits:** the timeline keeps its expanded entries in its own state (a controlled
`expandedIds` is the minor that grows it), and labels are a per-component prop rather than a
package-wide provider (a provider is the minor that grows it). The port tasks of
[the admin-ui-kit plan](../open/2026-08-28-admin-ui-kit-package.md) are not built.

## Tasks

- [x] **Task 1. Scaffolding.** `packages/admin-ui` from form and image-editor: `package.json`
      (published, version `0.0.0`, MUI 9 and React 19 peers, `catalog:` dev copies),
      `vite.config.ts`, both tsconfigs, `LICENSE`, the jsdom setup, a 100% coverage floor in
      the root `vitest.config.ts`, and `src/index.test.ts` pinning the exports.
- [x] **Task 2. Tones.** `src/tone.ts`: `StatusTone` and the theme palette path each tone
      paints with; an unknown tone falls back to neutral.
- [x] **Task 3. `StatTile` and `StatTileRow`.** Label, value, secondary line, tone stripe,
      skeletons while loading, an action button or link outside the pressable body, and
      `aria-pressed` when `onClick` makes it a toggle. The row is a wrapping grid, a named
      group when given a `label`.
- [x] **Task 4. Day grouping.** `src/timeline/days.ts`: calendar day keys in a time zone, days
      ago, groups in insertion order with undated entries last, and `Intl` defaults for the
      day header and the time column.
- [x] **Task 5. `TimelineList`.** A `ul` per day inside a group named by its header; time
      column and tone dot per entry; in-place detail with `aria-expanded`; selection with
      `aria-current`; "Show older" paging; empty, loading and error views, each a slot; every
      word in `labels`.
- [x] **Task 6. Stories.** `AdminUI/StatTile` and `AdminUI/TimelineList`, each story with a
      `play`: tiles as filters, an event log, paging, a change history with expanding detail,
      a side detail card, host-worded labels, empty, loading and failed.
- [x] **Task 7. Release notes.** Package README, changeset (minor, so `0.1.0`), decision 0015,
      roadmap and root README rows.

## Left for later

The package has no `verify` script (graph check, `size-limit`, `publint`, `attw`), which form
and image-editor have, so the gate does not yet check its tarball.

## Verification

`check-agent` runs `pnpm validate:ci`; the narrow runs are
`pnpm exec vitest run --project @vt-labs/admin-ui` and `--project storybook`.
