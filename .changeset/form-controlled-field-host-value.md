---
'@vt-labs/form': minor
---

`ControlledField` now treats the host's `value` as the source of truth, as a controlled React input does. After a change it reports with `isDraft: false`, the field shows `value` again if the host left it unchanged. Before, it kept showing the user's entry: a filter that maps a cleared day back to its default left the picker blank while the page still used the default, and now the default day comes back. A draft (`isDraft: true`, a half-typed date) stays on screen, and the field keeps focus. A host that stores every value it is given, such as `onChange={setDay}`, sees no change. A host that ignores some non-draft changes, or stores them later (after a debounce or an await), now sees the field return to `value` until it does.
