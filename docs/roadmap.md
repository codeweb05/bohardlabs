# Roadmap

Where everything stands, in one place. Every other document holds detail; this one holds
status and points at the detail. A reader who wants to know what is done, what is being
worked on, what is next and what is blocked reads this and follows a link, instead of
opening five files and reconciling them.

**Reviewed:** 2026-09-29.

## The rule

This file changes in the same commit as the thing it tracks. A plan moving from `open/` to
`done/`, a decision landing, a package publishing, a deferred upgrade clearing: each one
edits its row here. Progress inside a plan is not tracked here. A plan's own checkboxes are
the source of truth for that, and this file says only which plan is open, who has it, and
roughly where they are.

Status words, used the same way in every table below:

| Word          | Meaning                                                          |
| ------------- | ---------------------------------------------------------------- |
| `done`        | Shipped, with the date                                           |
| `in progress` | Someone has it; the row says who and where they are              |
| `ready`       | Nothing blocks it; it is waiting for someone to pick it up       |
| `blocked`     | Cannot start; the row says on what                               |
| `deferred`    | Deliberately not now; the linked document says what changes that |
| `open`        | A decision nobody has made; see the open questions               |

## Where things stand

| Workstream                                       | Status                                       | Next step                                       |
| ------------------------------------------------ | -------------------------------------------- | ----------------------------------------------- |
| [1. Publishing](#1-publishing)                   | four packages on npm; datatable at 3.3.0     | first release of admin-ui 0.1.0                 |
| [2. `@vt-labs/datatable`](#2-vt-labsdatatable)   | ported, hardened, on MUI 9; 23 features done | `noUncheckedIndexedAccess`, then feature item 1 |
| [3. New packages](#3-new-packages)               | 5 plans written, image-editor and form done  | rewrite the rest of plan 2, admin-ui-kit        |
| [4. Deferred candidates](#4-deferred-candidates) | 4 deferred                                   | nothing until a trigger fires                   |
| [5. Repo and tooling](#5-repo-and-tooling)       | hooks, jscpd; 3 upgrades deferred            | the monthly `pnpm outdated -r`                  |
| [6. Decisions](#6-decisions)                     | 15 made, 1 open                              | answer B before plan 4 starts                   |

## 1. Publishing

`@vt-labs/datatable` is the first package with `"private"` removed. Other packages stay
private until they are genuinely ready; flipping that flag is the decision to support the
thing forever.

| Step                                                                                                             | Status            | Detail                                                                                                   |
| ---------------------------------------------------------------------------------------------------------------- | ----------------- | -------------------------------------------------------------------------------------------------------- |
| Pick the npm scope                                                                                               | done (2026-08-28) | [decision 0001](decisions/0001-npm-scope.md)                                                             |
| Pick the license                                                                                                 | done (2026-09-28) | [decision 0007](decisions/0007-mit-license.md)                                                           |
| Remove `"private": true` from `@vt-labs/datatable`                                                               | done (2026-08-29) |                                                                                                          |
| Create the `vt-labs` org on npm, add the publishing account                                                      | done (2026-09-29) | decision 0001                                                                                            |
| First `pnpm release`: `@vt-labs/datatable@0.1.0`                                                                 | done (2026-09-29) | on `latest`                                                                                              |
| First release of `@vt-labs/form`: `0.1.0` on `latest`                                                            | done (2026-09-30) | skipped the prerelease; published with `pnpm publish`, like image-editor                                 |
| First release of `@vt-labs/image-editor`: `0.1.0` on `latest`                                                    | done (2026-09-30) | skipped the prerelease; published with `pnpm publish` since pre mode would tag it `next`                 |
| Publish datatable `1.0.0`, form and image-editor `0.1.1` on `latest`                                             | done (2026-11-26) | versioned 2026-10-01, out of pre mode                                                                    |
| First release of `@vt-labs/notification-preview` (since renamed `@vt-labs/nestjs-notification-preview`): `0.1.0` | done (2026-11-26) | unpublished from npm 2026-11-30                                                                          |
| First release of `@vt-labs/nestjs-notification-preview`; then retire `@vt-labs/notification-preview`             | done (2026-11-30) | 0.1.1 on `latest`; the old name was unpublished rather than deprecated                                   |
| Publish datatable `3.0.0`, form and image-editor `0.2.1` on `latest`                                             | done (2026-11-30) | 2.0.0 was never published; react-table 9 ships in 3.0.0                                                  |
| First release of `@vt-labs/admin-ui`: `0.1.0` on `latest`                                                        | pending           | changeset written 2026-12-30; [decision 0015](decisions/0015-admin-ui-starts-with-tiles-and-timeline.md) |

Each new package from section 3 joins this queue once its plan closes: the last task of
every plan writes the README and the changeset, and the package stays private until it is
ready to publish.

## 2. `@vt-labs/datatable`

The first package. The port is complete: 47 source files, 53 test files, 22 stories, each
one a demo, an interaction test and an axe check.

| Item                                                                            | Status                                                                          | Detail                                                                                                                           |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Port out of skipwash-admin, in one pass                                         | done (2026-08-28)                                                               | [`packages/datatable/port.md`](packages/datatable/port.md)                                                                       |
| Hardening pass: 805 tests, 27 written red against defects                       | done (2026-08-28)                                                               | [`packages/datatable/roadmap.md`](packages/datatable/roadmap.md#hardening-pass-2026-08-28)                                       |
| Stories with `play` functions and the a11y gate                                 | done (2026-08-28)                                                               | port.md                                                                                                                          |
| MUI 9 and pickers 9 support, peer ranges widened                                | done (2026-08-29)                                                               | [decision 0006](decisions/0006-mui-version.md)                                                                                   |
| `ConfirmDialog` exported, out of `src/internal/`                                | done (2026-08-29)                                                               | [`packages/datatable/port.md`](packages/datatable/port.md#what-is-public)                                                        |
| Turn on `noUncheckedIndexedAccess`                                              | ready, in its own change                                                        | [decision 0004](decisions/0004-no-unchecked-indexed-access.md)                                                                   |
| Default palette contrast                                                        | done (2026-11-30)                                                               | [decision 0013](decisions/0013-datatable-label-contrast.md)                                                                      |
| Lint findings left in the ported code (refs read in render, others)             | done, ESLint findings now fail as errors                                        | port.md, "Left alone"                                                                                                            |
| `@tanstack/react-table` 9, shipped in datatable 3.0.0                           | done (2026-11-30), folded into 3.0.0 with saved views, URL state and row detail | [plan](superpowers/plans/done/2026-11-27-datatable-react-table-9.md), [decision 0012](decisions/0012-datatable-react-table-9.md) |
| 3.0 consumer pass: `clearTableStorage`, controlled row detail, three seed fixes | done (2026-11-30), released in 3.1.0                                            | CHANGELOG 3.1.0                                                                                                                  |

### Feature backlog

[`packages/datatable/roadmap.md`](packages/datatable/roadmap.md) ranks 47 candidate
features across seven tracks (state foundations, UX, data out, editing, analytics, library
packaging, performance) and carries its own status table, which is the source of truth.
Its suggested sequence starts with item 1, preferences-only persistence, because items 2,
3, 6 and 26 sit on it.

| Where it stands | Items                                                                                                                                                                                                                                                     |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| done            | 0a, 0b, 1, 2, 3, 4, 5, 6, 8, 9, 10, 15, 16, 19, 20 and 40 to 47; the backlog names each; [plan](superpowers/plans/done/2026-11-30-datatable-views-url-detail.md) for 2, 3 and 9, [decision 0014](decisions/0014-datatable-row-detail-inside-the-table.md) |
| partial         | 18 inline edit, 29 accessibility conformance, 32 body-cell truncation                                                                                                                                                                                     |
| wired, unused   | 14 virtualization (a port exists in `admin-v2`)                                                                                                                                                                                                           |
| proposed        | the other 22                                                                                                                                                                                                                                              |

## 3. New packages

Five packages, each with a plan written to be executed task by task. The argument for each
is in [`extraction/README.md`](extraction/README.md); a plan assumes the argument is
settled. Take them in this order. Since [decision 0008](decisions/0008-target-consumers.md)
they are designed for promptiva and later projects rather than ported for the skipwash
apps, so each plan is rewritten as a design when it is picked up; form is the first, and
no longer depends on admin-ui.

| Order | Plan                                                                             | Package                                | Size      | Tasks | Status                                                                                                                                                                        | Blocked on                                                                                                                              |
| :---: | -------------------------------------------------------------------------------- | -------------------------------------- | --------- | :---: | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
|   1   | [image-editor](superpowers/plans/done/2026-09-30-image-editor-package.md)        | `@vt-labs/image-editor`                | redesign  | 12/12 | done (2026-09-30)                                                                                                                                                             | nothing ([spec](superpowers/specs/2026-09-30-image-editor-package-design.md))                                                           |
|   2   | [admin-ui-kit](superpowers/plans/open/2026-08-28-admin-ui-kit-package.md)        | `@vt-labs/admin-ui`                    | ~1000 loc |  1/9  | started (2026-12-30): stat tile and timeline shipped by [their own plan](superpowers/plans/done/2026-12-30-admin-ui-stat-tile-timeline.md); the port tasks wait for a rewrite | nothing                                                                                                                                 |
|   3   | [form](superpowers/plans/done/2026-09-29-form-package.md)                        | `@vt-labs/form`                        | redesign  | 14/14 | done (2026-09-30)                                                                                                                                                             | nothing ([spec](superpowers/specs/2026-09-29-form-package-design.md))                                                                   |
|   4   | [api-client](superpowers/plans/open/2026-08-28-api-client-package.md)            | `@vt-labs/api-client`                  | 1200 loc  |  0/9  | blocked                                                                                                                                                                       | [open question B](decisions/open-questions.md#b-do-skipwash-api-and-smarthip-backend-share-the-response-envelope), a check, not a build |
|   5   | [admin-shell](superpowers/plans/open/2026-08-28-admin-shell-package.md)          | `@vt-labs/admin-shell`                 | 1120 loc  |  0/8  | blocked                                                                                                                                                                       | plan 2                                                                                                                                  |
|   6   | [nestjs-notification-preview](../packages/nestjs-notification-preview/README.md) | `@vt-labs/nestjs-notification-preview` | new       |   -   | 0.1.0 versioned (2026-11-27), renamed from `@vt-labs/notification-preview`, [decision 0011](decisions/0011-nestjs-notification-preview-name-and-bundled-react.md)             | nothing                                                                                                                                 |

Each package that has shipped keeps its feature backlog beside the datatable's:
[`packages/form/roadmap.md`](packages/form/roadmap.md) (9 items, all done) and
[`packages/image-editor/roadmap.md`](packages/image-editor/roadmap.md) (2 proposed), both
from a consuming admin app's requests on 2026-10-26. Each backlog's status table is the
source of truth for its items.

High-level designs for the next round, written 2026-11-26 for discussion before any code:
[datatable](superpowers/specs/2026-11-26-datatable-next-features.md),
[form](superpowers/specs/2026-11-26-form-next-features.md) and
[image-editor](superpowers/specs/2026-11-26-image-editor-next-features.md). Each names its
order, its API, its semver bump and the questions to settle first. Task plans follow once
those are answered.

When a plan starts, its status becomes `in progress (owner, task N)`. When its last task
is checked off, the file moves to `superpowers/plans/done/`, the link here follows it, and
the status becomes `done (date)`.
[`superpowers/plans/README.md`](superpowers/plans/README.md) says how to execute one.

## 4. Deferred candidates

Four candidates were surveyed and deliberately not planned: `sse-client`, `excel-export`,
`directions-map` and `notifications`. The reasons, and what would change each answer, are
in [`extraction/README.md`](extraction/README.md), "Deferred, with reasons", with a
proposal per candidate beside it. `excel-export` in particular is not a package at all but
datatable items 15 and 16.

A handful of `lib/` modules (`pwa`, `zod`, `toast`, `firebase`) are each too small to pay
for a package. If several are wanted at once, one `@vt-labs/web-utils` is the shape to
consider. Nobody has asked for that yet.

## 5. Repo and tooling

The monthly routine and the ledger of upgrades deliberately not taken are in
[`repo/dependency-upgrades.md`](repo/dependency-upgrades.md). Last reviewed 2026-08-29.
Husky, lint-staged, commitlint and jscpd landed 2026-08-29; the split is in
[`repo/tooling.md`](repo/tooling.md).

| Upgrade                                | Status             | Clears when                                                     |
| -------------------------------------- | ------------------ | --------------------------------------------------------------- |
| TypeScript 7 (on 6.0.3)                | deferred           | typescript-eslint supports TS 7.1; then a one-line catalog bump |
| `@tanstack/react-table` 9.3.1          | taken (2026-11-27) | published in datatable 3.0.0 (2026-11-30)                       |
| `oxc-transform-react` 0.147 (on 0.145) | deferred           | `@vitejs/plugin-react` widens its peer; bump the two together   |

The repo's own Claude Code setup landed on 2026-08-29 and is in `.claude/`: five skills
holding the situational rules `CLAUDE.md` points at (`library-boundaries`,
`component-authoring`, `storybook-stories`, `testing-and-validation`, `shipping-a-change`),
two read-only review agents (`lib-reviewer`, `api-surface-auditor`), and the git rules under
which agents commit their own work on a branch. `CLAUDE.md` indexes all of it.

Nothing else is open on the tooling side. [`repo/tooling.md`](repo/tooling.md) and
[`repo/ci.md`](repo/ci.md) describe what exists and why.

## 6. Decisions

Fifteen made, one open. The log is [`decisions/README.md`](decisions/README.md); the open ones
are in [`decisions/open-questions.md`](decisions/open-questions.md).

| Question                                            | Status | Blocks             |
| --------------------------------------------------- | ------ | ------------------ |
| B. Shared response envelope across the two backends | open   | plan 4, api-client |

Work that a decision created and that is still pending appears in the sections above (the
npm org in 1, `noUncheckedIndexedAccess` in 2) rather than here.
