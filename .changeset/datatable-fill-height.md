---
'@vt-labs/datatable': minor
---

`fillHeight` sizes the table's scroll container so the table ends at the bottom of the window and its body is the only thing that scrolls, whatever sits above it. The last row in view is whole, not cut mid-line, unless trimming to it would leave less than `minBodyHeight`. It is measured before the rows first paint and again when the window, the table or anything around it changes size, and when rows change. In fullscreen the table fills the screen. Pass `true`, or a `FillHeightOptions` object: `minBodyHeight` (default `240`, the least the body gets before the page scrolls instead), `wholeRows` (default `true`) and `bottomOffset` (default `0`, pixels kept free for something below the table such as a page footer). It wins over `maxHeight` and has no effect on the mobile card view. Pair it with `stickyHeader`.
