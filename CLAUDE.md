# CLAUDE.md — lib

Monorepo for publishable npm packages: Node, NestJS, React, and other JS/TS libraries.
This file loads on every message, so it stays lean. Package-specific rules live in that
package's own `CLAUDE.md`; situational rules live in `.claude/skills/`.

## What this repo is

A **library** repo, not an app repo. That distinction drives almost every rule below: code
here runs inside somebody else's build, under their React version, their bundler, their
theme, their locale, and their test runner. Anything you cannot see from inside this repo
is a constraint you have to design for rather than discover later.

Practical consequences:

- **No app imports.** No `@/…` aliases, no framework-specific globals, no reaching for a
  config file that only exists in the consuming app. If a package needs something from its
  host, it takes it as a prop, an option, or an adapter.
- **Peer, not dependency.** Anything the consumer also holds an instance of (React,
  MUI, TanStack, Nest) is a `peerDependency`, listed again in `devDependencies` so this
  repo can build and test against it. Bundling a second copy of React or of a
  `@tanstack/react-table` type is a bug that only shows up in the consumer's install.
- **The public surface is the contract.** Anything exported from a package's `index.ts` is
  something a stranger depends on and a semver-major to change. Export deliberately.
- **Breaking changes cost real money.** Deprecate with a working fallback, ship the
  removal in the next major.

## Layout

```
.
├── packages/          # published libraries, one directory each
│   └── datatable/     # first package: server-driven React data table
├── apps/
│   └── storybook/     # the showcase; aggregates stories from every package
├── docs/              # see docs/README.md for the map
│   ├── roadmap.md     # where everything stands; links to every plan, backlog and decision
│   ├── decisions/     # the decision log, one file each, plus open-questions.md
│   ├── repo/          # how this repo works: tooling, CI
│   ├── packages/      # per-package history and roadmap
│   ├── extraction/    # what else is worth pulling out of the apps, and why
│   └── superpowers/   # implementation plans, one per unit of work
├── .claude/                   # skills, agents and permissions for this repo
│   ├── skills/                # the situational rules, one folder per topic
│   └── agents/                # review passes to hand a change to
├── pnpm-workspace.yaml        # workspace globs + the shared version catalog
├── turbo.json                 # task graph
├── .oxlintrc.json             # the fast lint pass (editor + `pnpm lint`)
├── eslint.config.js           # the slow pass: sonarjs, storybook, react-hooks v7
└── tsconfig.base.json         # every package extends this
```

## Commands

Run from the root; Turborepo fans out and caches.

| Command            | What it does                                                |
| ------------------ | ----------------------------------------------------------- |
| `pnpm build`       | Build every package (JS via Vite lib mode, types via `tsc`) |
| `pnpm typecheck`   | `tsc --noEmit` everywhere                                   |
| `pnpm test`        | One Vitest run: every package's unit tests plus the stories |
| `pnpm test:cov`    | The same run with a merged coverage report                  |
| `pnpm lint`        | oxlint. Half a second; this is the default                  |
| `pnpm lint:types`  | oxlint's type-aware rules (floating promises, and friends)  |
| `pnpm lint:eslint` | The slow pass: sonarjs, storybook, react-hooks v7           |
| `pnpm format`      | oxfmt                                                       |
| `pnpm jscpd`       | Copy-paste detection across `packages/`                     |
| `pnpm validate`    | lint + format:check + jscpd + typecheck + test + build      |
| `pnpm validate:ci` | `validate` plus the ESLint pass. Pre-push and CI            |
| `pnpm storybook`   | Showcase on <http://localhost:6006>                         |
| `pnpm changeset`   | Record a version bump + changelog entry for a change        |
| `pnpm release`     | Build, then `changeset publish`                             |

Tests are the exception to "Turborepo fans out": `vitest.config.ts` at the root declares one
run with a project per package plus one for the stories, so `pnpm test` is a single Vitest
process. `vitest run --project @vt-labs/datatable` or `--project storybook` narrows it.
Coverage is the reason the config lives at the root rather than in each package; the comment
in the file has the details.

`pnpm --filter @vt-labs/datatable build` scopes a Turborepo task to one package. Lint is not
one of them: one flat config at the root covers everything, so `pnpm lint` is always the
whole workspace.

Linting is split in two on purpose. oxlint is the day-to-day pass and what the editor runs
on every keystroke; ESLint holds only what oxlint has no equivalent for and runs on the
files you commit, then again on the whole tree at push and in CI. `docs/repo/tooling.md`
has the reasoning, including why the repo uses both pnpm workspaces and Turborepo, and
Turborepo rather than Nx. Do not add a rule to ESLint that oxlint already covers, and do
not turn `eslint.enable` back on in the editor.

## Versioning and release

[Changesets](https://github.com/changesets/changesets). Every change that touches a
package's published output needs a changeset: `pnpm changeset`, pick the packages, pick
patch/minor/major, write the line that will appear in the consumer's changelog. Write it
for someone who did not read the diff.

`pnpm version-packages` applies pending changesets to versions and changelogs.
`pnpm release` publishes. Neither runs automatically.

## The version catalog

Shared dependency versions live in the `catalog:` block of `pnpm-workspace.yaml`, and
package.json files say `"react": "catalog:"` instead of a range. Bump in one place. Two
copies of React in a workspace break hooks in ways that look like unrelated render bugs,
and this is what prevents it.

A `peerDependencies` range is written out in full, never `catalog:` — it describes what a
consumer may bring, which is deliberately wider than what this repo builds against.

## Adding a package

1. `packages/<name>/` with `package.json`, `tsconfig.json`, `tsconfig.build.json`,
   `vite.config.ts`, `src/index.ts`. Copy `packages/datatable/` and strip it.
2. `"private": true` until it is genuinely ready to publish. Flipping it is the decision
   to support the thing forever.
3. Extend `tsconfig.base.json`. Do not re-declare compiler options it already sets.
4. Shared deps as `catalog:`. Host-owned deps as peers.
5. A `README.md` that opens with what the package does and who it is for, not with install
   instructions.
6. Stories in `packages/<name>/src/**/*.stories.tsx` for anything with a UI. The showcase
   picks them up with no registration step.

## Showcase: Storybook

`apps/storybook` is the workbench and the demo. Stories live **next to the source** inside
each package, not in the app; the app only aggregates them. A story therefore imports the
component the way a consumer would.

Stories are also the test suite for UI. `@storybook/addon-vitest` runs every story in a
real Chromium through Vitest, so one story file is the demo, the interaction test, and the
a11y check at once:

- the `play` function is the interaction test (`vitest run --project storybook`);
- `parameters.a11y.test = 'error'` in `.storybook/preview.tsx` turns an axe violation into
  a failing test, not a panel warning.

Write the `play` function for anything with behaviour. A story with no `play` asserts
nothing and will drift.

The preview renders under **plain MUI light and dark themes**, switchable from the
toolbar. That is deliberate: a component that only looks right under one app's palette is
not ready to publish, and this is where that shows up first.

## Skills and agents

The rules below are the short version, and they load on every message. The long version lives
in `.claude/skills/`, one folder per topic, loaded only when that topic comes up. Read the
skill before doing the thing; it has the reasoning, the examples and a checklist, and this
file has only the rule.

| Skill                    | Read it before                                                              |
| ------------------------ | --------------------------------------------------------------------------- |
| `library-boundaries`     | Touching a dependency, a peer range, the catalog, or a package's `index.ts` |
| `component-authoring`    | Writing or editing a component, a hook, or anything with styling in it      |
| `storybook-stories`      | Adding or editing a story or an MDX guide                                   |
| `testing-and-validation` | Writing a test, debugging a failing one, or clearing the pre-PR gate        |
| `shipping-a-change`      | Finishing a unit of work: changesets, docs, the roadmap, the decision log   |

Two agents in `.claude/agents/` are review passes, not authors. Both are read-only.

| Agent                 | Hand it                                                                            |
| --------------------- | ---------------------------------------------------------------------------------- |
| `lib-reviewer`        | A finished change, before handover. Reviews it as a consumer's install             |
| `api-surface-auditor` | A change to `index.ts`, a prop, a default or a peer range. Reports the semver bump |

## How to work here

- **Say what you assumed.** If a request has two readings, name both and pick one out loud
  rather than silently. If something is genuinely unclear, ask instead of guessing.
- **Smallest thing that works.** No abstraction for one call site, no option nobody asked
  for, no error handling for a state that cannot happen. Published API is the most expensive
  code in the repo to add and the hardest to remove.
- **Surgical diffs.** Every changed line should trace to the request. Do not reformat, rename
  or improve adjacent code on the way past; if you spot something unrelated, say so and leave
  it. Clean up only the orphans your own change created.
- **Verify, do not assert.** "Add validation" becomes "write the failing test, then make it
  pass". Have `check-agent` run the command (see "Checks" below) and report what it printed.
  A claim that something passes, without the output, is a claim.
- **Match the surrounding code**, including its comment density and its naming, even where
  you would have done it differently.

## Hard rules

- Never `any`, `@ts-ignore`, `@ts-expect-error`, or `as unknown as` to get past a type
  mismatch. Fix the type. The one sanctioned exception is the generic-context bridge in
  `packages/datatable/src/DataTableContext*.ts(x)`, commented at each site.
- Never hardcode a user-facing string inside a component. Take it as a prop with an
  English default, so a consumer can translate it. There is no i18n framework here; that
  is the consumer's job.
- Never hardcode a colour. Read theme tokens (`primary.main`, `divider`,
  `text.secondary`), so the component follows the consumer's theme.
- Never import from another package's `src/`. Import from its package name; the workspace
  link resolves it.
- Defensive types at the boundary: a consumer will pass partial data, and the compiler will
  not stop them. Keep `| null` / `?` and null-check.
- No barrel imports of icon packs (`@mui/icons-material/X`, never the barrel). A library
  that pulls in the whole pack costs every consumer the same.
- Never `// eslint-disable` or `// oxlint-disable` a finding you have not understood. If a
  rule is wrong for this repo, turn it off in the config with a comment saying why, so the
  decision is in one place instead of scattered through the source.

## Checks: one agent at a time

Only one agent on this machine runs checks at a time. It is named `check-agent`. Checks are
any lint, `format:check`, `jscpd`, `typecheck`, `build`, `validate`, `validate:ci` and every
Vitest run, including a narrow `--project` or path run. Every other session and subagent
writes and commits code without running them.

- **Asking for a run.** Send `check-agent` the worktree path and the commands with
  `SendMessage`. It runs them one at a time, in that worktree, and returns each result with its
  error text. That output is what you report.
- **Finding it.** Look for `check-agent` with `ListAgents` and spawn it if none is listed.
  Never start a second one, and never hand checks to parallel subagents.
- **Pushing.** A push the user approved goes through `check-agent` too, because pre-push runs
  the whole gate.
- **Hooks are the exception.** `pre-commit` and `commit-msg` run on every commit as usual.

Several repositories share this machine, and each check run takes all of it. On 27 November
2026 one lib session had subagents running the full gate in one worktree and Vitest in two
others, while six other Claude sessions on the machine slowed to a crawl.

## Git

Claude and other agents **commit their own work**, without asking first. The hooks are the
gate, so a commit that passes them is a commit you may make.

- **Branch first.** Work goes on `<type>/<short-slug>` (`feature`, `fix`, `chore`,
  `refactor`, `docs`, `release`, `hotfix`), never straight onto `main`. A worktree branch
  counts.
- **Linear history, always.** No merge commits, on `main` or on a branch. Bring a branch up
  to date with `git rebase main`, never `git merge main`, and land it on `main` with
  `git merge --ff-only <branch>`, which moves the pointer and adds no commit. Pull with
  `git pull --rebase`. Set `git config merge.ff only` and `git config pull.rebase true` in
  each clone, so a stray merge fails instead of landing.
- **Conventional commits.** `commitlint.config.js` enforces the type: `feat`, `fix`,
  `refactor`, `test`, `docs`, `chore`, `perf`, `ci`, `revert`. A scope is optional and, when
  used, names the package (`feat(datatable): …`). Subject in the imperative, lower case, no
  trailing period, header under 120 characters.
- **One unit of work per commit.** The code, its test, its changeset, and any
  `docs/roadmap.md` or decision-log edit it needs land in the same commit.
- **Stage by name.** `git add <paths>`, never `git add -A`, `git add .` or `git commit -a`.
  Check `git status` first so a file `pnpm format` touched, or someone else's edit, does not
  ride along.
- **Move with `git mv`**, so `git log --follow` still reaches the history.
- **Never `--no-verify`.** A failing hook is a failing gate: fix the cause and make a new
  commit. Do not amend a commit that is already pushed.
- **Ask first** for anything that rewrites or discards history or leaves this machine:
  `push`, `reset --hard`, rebasing anything already pushed or already on `main`, `clean`,
  force-anything, deleting a branch, landing on `main`, opening a PR. Rebasing your own
  unpushed branch onto `main` is the linear-history rule above and needs no ask.

Review agents (`lib-reviewer`, `api-surface-auditor`) stay read-only and never commit.

## Text

For human-readable text (README, changelog, story docs, comments):

- No em-dashes; use commas, periods, or parentheses.
- Cut filler and hedging ("basically", "essentially", "it's worth noting").
- Vary sentence length; don't pad a short correct statement.
- Avoid LLM tells ("it's not just X, it's Y", "delve", overwrought openers).
- Reread before finishing; delete anything that doesn't earn its place.

## Decisions and status

`docs/decisions/` is the decision log, one numbered file per decision, and
`docs/decisions/open-questions.md` holds the ones not made yet. Read both before assuming
an answer. Do not invent an answer to a question parked there; either use the placeholder
or ask.

`docs/roadmap.md` is where everything stands. It changes in the same commit as the thing it
tracks: a plan starting or finishing, a decision landing, a package publishing.
