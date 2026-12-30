# Decisions

The decision log. One file per decision, numbered in the order they were made, and a file
never moves once written. A decision that gets reversed gets a new entry that says so and
links back; the old one keeps its number and gains a "superseded by" line.

Questions that have not been answered yet live in [`open-questions.md`](open-questions.md)
and nowhere else. Nothing there should be answered by guessing; if work is blocked on one,
ask. The day one is answered, it leaves that file and becomes the next numbered entry here.

## Log

| #    | Decision                                                                                                                          | Status      | Date       |
| ---- | --------------------------------------------------------------------------------------------------------------------------------- | ----------- | ---------- |
| 0001 | [npm scope is `@vt-labs/*`](0001-npm-scope.md)                                                                                    | decided     | 2026-08-28 |
| 0002 | [Packages ship ESM only](0002-esm-only.md)                                                                                        | provisional | 2026-08-28 |
| 0003 | [The React Compiler runs here, not in the consumer](0003-react-compiler.md)                                                       | decided     | 2026-08-28 |
| 0004 | [`noUncheckedIndexedAccess` goes on, in its own change](0004-no-unchecked-indexed-access.md)                                      | decided     | 2026-08-28 |
| 0005 | [The DataTable feature backlog lives in this repo](0005-datatable-roadmap-location.md)                                            | decided     | 2026-08-28 |
| 0006 | [MUI: pinned to the app first, then upgraded](0006-mui-version.md)                                                                | decided     | 2026-08-28 |
| 0007 | [Packages are MIT licensed](0007-mit-license.md)                                                                                  | decided     | 2026-09-28 |
| 0008 | [The packages are for new projects, not the skipwash apps](0008-target-consumers.md)                                              | decided     | 2026-09-29 |
| 0009 | [An optional heavy peer gets its own subpath entry](0009-optional-peers-get-a-subpath.md)                                         | decided     | 2026-09-29 |
| 0010 | [A new `DataTableLabels` key is a minor](0010-new-label-key-is-a-minor.md)                                                        | decided     | 2026-11-27 |
| 0011 | [The notification preview is a Nest module, and its React is bundled](0011-nestjs-notification-preview-name-and-bundled-react.md) | decided     | 2026-11-27 |
| 0012 | [Datatable 2.0 on react-table 9: what the public surface keeps](0012-datatable-react-table-9.md)                                  | decided     | 2026-11-27 |
| 0013 | [The table darkens its primary labels on its own tints](0013-datatable-label-contrast.md)                                         | decided     | 2026-11-30 |
| 0014 | [The row detail panel is built inside the datatable](0014-datatable-row-detail-inside-the-table.md)                               | decided     | 2026-11-30 |
| 0015 | [`@vt-labs/admin-ui` starts with the stat tile and the timeline](0015-admin-ui-starts-with-tiles-and-timeline.md)                 | decided     | 2026-12-30 |

**Status** means: `decided` is settled and the reasoning is in the file; `provisional` is
settled until a named trigger fires, and the file says what the trigger is; `superseded`
points at the entry that replaced it.

Work that a decision creates (an org to create, a flag to turn on) is not tracked here. It
goes on the [roadmap](../roadmap.md), which links back to the decision.

## Adding one

Copy the shape of any entry: a status line, the context that forced the choice, the
decision, and what follows from it. Keep the reasoning as it stood when the call was made;
if it turns out wrong, that is what the next entry is for. Add the row above in the same
commit.
