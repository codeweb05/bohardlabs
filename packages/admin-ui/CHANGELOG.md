# @vt-labs/admin-ui

## 0.1.0

### Minor Changes

- 98787e2: First release. `StatTile` shows a label, a value, an optional secondary line and a tone from your theme's palette; with `onClick` it is a toggle button (`aria-pressed`), so a row of tiles can filter a list, and `StatTileRow` lays tiles out in a row that wraps on narrow screens. `TimelineList` groups timestamped entries by calendar day in a time zone you pass, under day headers you can word yourself, and draws a time column and a tone dot beside each entry; entries can expand in place (`renderDetail`) and be selected for a side card (`selectedId`, `onSelect`), and a "Show older" button drives cursor paging. Every visible word is a prop with an English default. Peers: React 19 and MUI 9.
