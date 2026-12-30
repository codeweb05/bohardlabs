# @vt-labs/admin-ui

MUI building blocks for admin screens, for React apps that already use MUI. Two pieces today:

- `StatTile`: a figure with a label, a secondary line and a status tone. Give it `onClick`
  and it becomes a toggle button, so a row of tiles can filter the list under it.
- `TimelineList`: timestamped entries grouped by calendar day, newest first as you pass
  them, with a time column, a tone dot, optional in-place detail, selection for a side card,
  and a "Show older" button for cursor paging.

Every word either component shows is a prop with an English default. Colours come from your
theme's palette.

## Install

```sh
pnpm add @vt-labs/admin-ui @mui/material @mui/icons-material @emotion/react @emotion/styled
```

Peers: `react` and `react-dom` 19, `@mui/material` and `@mui/icons-material` 9, `@emotion/react`
and `@emotion/styled` 11.

## Tones

`StatusTone` is `'neutral' | 'ok' | 'warn' | 'error' | 'info'`. Neutral paints with
`text.disabled`; the others with `success.main`, `warning.main`, `error.main` and `info.main`.

## StatTile

```tsx
import {StatTile, StatTileRow} from '@vt-labs/admin-ui';

<StatTileRow label="Summary">
  <StatTile label="Online" value="Yes" secondary="Seen 2 minutes ago" tone="ok" />
  <StatTile
    label="Needs a look"
    value={3}
    tone="warn"
    selected={filter === 'look'}
    onClick={() => setFilter(filter === 'look' ? null : 'look')}
  />
</StatTileRow>;
```

| Prop        | Type                                           | Notes                                                         |
| ----------- | ---------------------------------------------- | ------------------------------------------------------------- |
| `label`     | `ReactNode`                                    | Required.                                                     |
| `value`     | `ReactNode`                                    | Required.                                                     |
| `secondary` | `ReactNode`                                    | A smaller line under the value.                               |
| `tone`      | `StatusTone`                                   | The left stripe. Default `neutral`.                           |
| `action`    | `{label: string; onClick?: () => void; href?}` | A small button, or a link when `href` is set, below the body. |
| `loading`   | `boolean`                                      | Skeletons in place of the value and secondary line.           |
| `onClick`   | `() => void`                                   | Makes the body a toggle button.                               |
| `selected`  | `boolean`                                      | Pressed state; `aria-pressed` when `onClick` is set.          |

`StatTileRow` takes `children`, an optional `label` (which makes it a named group) and
`minTileWidth` in pixels (default 180). Tiles wrap onto new lines as the row narrows.

## TimelineList

```tsx
import {TimelineList} from '@vt-labs/admin-ui';

<TimelineList
  items={page.items}
  getId={(e) => e.id}
  getTimestamp={(e) => e.occurredAt}
  getTone={(e) => e.tone}
  renderItem={(e) => e.title}
  locale="en-GB"
  timeZone="Europe/London"
  formatDayLabel={(day) => (day.daysAgo === 0 ? t('today') : formatDate(day.date))}
  hasMore={Boolean(page.nextCursor)}
  loadingMore={isFetchingNext}
  onLoadMore={fetchNext}
/>;
```

| Prop                 | Type                                        | Notes                                                                                                                   |
| -------------------- | ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `items`              | `readonly T[] \| null \| undefined`         | Grouped in the order given; entries with no valid timestamp go last.                                                    |
| `getId`              | `(item) => string`                          | Required.                                                                                                               |
| `getTimestamp`       | `(item) => string \| null \| undefined`     | An ISO timestamp with a time and an offset (`Z` or `+02:00`). Required.                                                 |
| `renderItem`         | `(item, {date, selected, expanded})`        | Draws the entry. Required.                                                                                              |
| `getTone`            | `(item) => StatusTone \| null \| undefined` | The dot's colour. Default neutral.                                                                                      |
| `renderDetail`       | `(item) => ReactNode`                       | Adds an expand button; the detail opens in place.                                                                       |
| `hasDetail`          | `(item) => boolean`                         | Limits which entries can expand.                                                                                        |
| `locale`, `timeZone` | `string \| null`                            | Used for grouping and the default header and time text. Default the browser's; an unknown value throws, as `Intl` does. |
| `formatDayLabel`     | `(day: TimelineDay) => ReactNode`           | The day header for dated days; undated ones use `labels.unknownDay`.                                                    |
| `formatTime`         | `(date: Date) => ReactNode`                 | The time column.                                                                                                        |
| `selectedId`         | `string \| null`                            | The entry marked `aria-current`.                                                                                        |
| `onSelect`           | `(item) => void`                            | Makes each entry a button, so `renderItem` must draw no links or buttons of its own.                                    |
| `hasMore`            | `boolean`                                   | Shows the "Show older" button, under an empty page too.                                                                 |
| `loadingMore`        | `boolean`                                   | Puts that button in its loading state.                                                                                  |
| `onLoadMore`         | `() => void`                                | Called by that button.                                                                                                  |
| `loading`            | `boolean`                                   | With no entries, shows the loading view.                                                                                |
| `error`, `onRetry`   | `unknown`, `() => void`                     | Shows the error view, with a retry button when `onRetry` is set.                                                        |
| `labels`             | `Partial<TimelineListLabels>`               | Merged over `DEFAULT_TIMELINE_LIST_LABELS`.                                                                             |
| `slots`              | `{empty?, loading?, error?}`                | Components that replace the default views.                                                                              |

`TimelineDay` is `{key, date, daysAgo}`; `daysAgo` is 0 for today and 1 for yesterday in the
time zone given, and all three are `null` for undated entries. Without `formatDayLabel`, today
and yesterday read as `Intl.RelativeTimeFormat` words in `locale`, and other days as a full date.

The list is a `ul` per day, each inside a group named by its day header. The expand button
carries `aria-expanded` and works from the keyboard.

## License

MIT
