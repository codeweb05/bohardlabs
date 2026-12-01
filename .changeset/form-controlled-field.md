---
'@vt-labs/form': minor
---

Add `ControlledField`, to use one of the package's fields outside a form, bound to a `value` and an `onChange` the host holds, as a filter bar does. The field keeps its value shape, label, aria wiring and size. `onChange` reports each value the user enters and is never called for a change `value` made; `error` shows under the field while the host passes it, through `formatError`.
