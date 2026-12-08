---
'@vt-labs/form': minor
---

`ControlledField`'s `onChange` now gets a second argument, `{isDraft}`, so a host can tell a cleared date or time picker from one the user is still typing into. Both still report `null`, as before. `isDraft` is `true` when the null stands for an entry the picker cannot hold yet (a half-typed year, or a date outside its min or max) and `false` for a clear and for every non-picker field. A filter that falls back to a default day on a clear can now write `onChange={(next, {isDraft}) => { if (!isDraft) setDay(next ?? today); }}` instead of ignoring every `null`. Existing one-argument handlers keep working unchanged. The new `ControlledFieldChange` type is exported from the root entry.
