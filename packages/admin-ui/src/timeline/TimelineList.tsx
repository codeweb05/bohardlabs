import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import Collapse from '@mui/material/Collapse';
import IconButton from '@mui/material/IconButton';
import Skeleton from '@mui/material/Skeleton';
import Typography from '@mui/material/Typography';
import {useEffect, useId, useState, type ComponentType, type ReactNode} from 'react';

import {toneColor, type StatusTone} from '../tone.js';
import {dayKey, defaultDayLabel, defaultTime, groupByDay, type TimelineDay} from './days.js';
import {mergeTimelineLabels, type TimelineListLabels} from './labels.js';

/** What `renderItem` gets alongside the entry, so it can adapt to the entry's state. */
export interface TimelineItemContext {
  /** The entry's parsed timestamp, or `null` when it is missing or invalid. */
  readonly date: Date | null;
  /** Whether this entry is the one `selectedId` names. */
  readonly selected: boolean;
  /** Whether this entry's detail is open. */
  readonly expanded: boolean;
}

/** The props of the empty and loading slots. */
export interface TimelineListStateProps {
  /** The list's labels, defaults merged with the `labels` prop. */
  readonly labels: TimelineListLabels;
}

/** The props of the error slot. */
export interface TimelineListErrorProps extends TimelineListStateProps {
  /** Whatever was passed as `error`. */
  readonly error: unknown;
  /** The list's `onRetry`. Absent when the host gave none, in which case offer no retry. */
  readonly onRetry?: () => void;
}

/**
 * Replacements for the list's own state views. Build the object once, outside the component
 * (a module constant): an object written inline re-mounts each slot on every render.
 */
export interface TimelineListSlots {
  /** Shown when there are no entries, nothing is loading and there is no error. */
  readonly empty?: ComponentType<TimelineListStateProps>;
  /** Shown while the first page loads (`loading` with no entries yet). */
  readonly loading?: ComponentType<TimelineListStateProps>;
  /** Shown when `error` is set: in place of the list when it is empty, under it otherwise. */
  readonly error?: ComponentType<TimelineListErrorProps>;
}

export interface TimelineListProps<T> {
  /** The entries, in the order to show them. Usually newest first, as the server sorted them. */
  readonly items: readonly T[] | null | undefined;
  /** A stable, unique id for an entry. Used for keys, `selectedId` and the expanded state. */
  readonly getId: (item: T) => string;
  /**
   * The entry's time as an ISO 8601 string with a time and an offset (`2026-03-10T14:05:00Z`).
   * A bare date is read as midnight UTC, which is the day before in the Americas. Missing or
   * invalid times go in a last group.
   */
  readonly getTimestamp: (item: T) => string | null | undefined;
  /** Draws one entry. The list supplies the time column and the tone dot around it. */
  readonly renderItem: (item: T, context: TimelineItemContext) => ReactNode;
  /** The colour of the entry's dot. Defaults to `neutral`. The dot is decorative, so say the same in `renderItem`. */
  readonly getTone?: (item: T) => StatusTone | null | undefined;
  /**
   * Makes entries expandable: each gets a toggle button (`aria-expanded`) that opens this
   * content in place, under the entry.
   */
  readonly renderDetail?: (item: T) => ReactNode;
  /** Limits which entries can expand when `renderDetail` is set. Defaults to all of them. */
  readonly hasDetail?: (item: T) => boolean;
  /** The BCP 47 locale for day headers and times. Defaults to the browser's. A malformed tag throws, as `Intl` does. */
  readonly locale?: string | null;
  /**
   * The IANA time zone that decides which day an entry falls on, and the times shown.
   * Defaults to the browser's. An unknown zone throws, as `Intl` does.
   */
  readonly timeZone?: string | null;
  /**
   * The text of a day's header. The default says today and yesterday through
   * `Intl.RelativeTimeFormat` and gives other days as a full date. Pass your own to use the
   * app's words: `(day) => (day.daysAgo === 0 ? t('today') : …)`. Not called for the group
   * of entries without a timestamp, which shows `labels.unknownDay`.
   */
  readonly formatDayLabel?: (day: TimelineDay) => ReactNode;
  /** The text of an entry's time column. Defaults to hours and minutes in `locale` and `timeZone`. */
  readonly formatTime?: (date: Date) => ReactNode;
  /** The id of the selected entry, highlighted and marked `aria-current`. */
  readonly selectedId?: string | null;
  /**
   * Makes each entry a button that reports itself, for opening a side detail card. With it
   * set, `renderItem` should draw no links or buttons of its own: they would sit inside the
   * entry's button.
   */
  readonly onSelect?: (item: T) => void;
  /** Whether older entries exist. Shows the "Show older" button, under an empty page too. */
  readonly hasMore?: boolean;
  /** Whether the next page is loading. The button shows a spinner and cannot be pressed again. */
  readonly loadingMore?: boolean;
  /** Called when the "Show older" button is pressed. Fetch the next cursor's page and append it to `items`. */
  readonly onLoadMore?: () => void;
  /** Whether the first page is loading. With no entries yet, shows the loading state. */
  readonly loading?: boolean;
  /** Anything truthy shows the error state. It is passed through to `slots.error` untouched. */
  readonly error?: unknown;
  /** Called by the error state's retry button. Without it the default error state offers no retry. */
  readonly onRetry?: () => void;
  /** Overrides any of the list's words. Keys left out keep their English default. */
  readonly labels?: Partial<TimelineListLabels>;
  /** Replaces the empty, loading or error view. See `TimelineListSlots`. */
  readonly slots?: TimelineListSlots;
}

function DefaultEmpty({labels}: Readonly<TimelineListStateProps>) {
  return (
    <Typography variant="body2" sx={{color: 'text.secondary', py: 3, textAlign: 'center'}}>
      {labels.empty}
    </Typography>
  );
}

function DefaultLoading({labels}: Readonly<TimelineListStateProps>) {
  return (
    <Box role="status" aria-label={labels.loading} sx={{display: 'flex', flexDirection: 'column', gap: 1, py: 1}}>
      <Skeleton variant="text" width="30%" />
      <Skeleton variant="rounded" height={40} />
      <Skeleton variant="rounded" height={40} />
      <Skeleton variant="rounded" height={40} />
    </Box>
  );
}

function DefaultError({labels, onRetry}: Readonly<TimelineListErrorProps>) {
  return (
    <Alert
      severity="error"
      action={
        onRetry && (
          <Button color="inherit" size="small" onClick={() => onRetry()}>
            {labels.retry}
          </Button>
        )
      }
    >
      {labels.error}
    </Alert>
  );
}

/** The width the time column takes, so every dot lines up down the list. */
const TIME_COLUMN = '5rem';

/** The tone dot's diameter in pixels. */
const DOT_SIZE = 10;

/** How often the list checks whether the calendar day has changed under it. */
const DAY_CHECK_MS = 60_000;

/**
 * A day-grouped, cursor-paged list of timestamped entries: an activity feed, an event log,
 * a change history.
 *
 * Entries are grouped by calendar day in `timeZone`, each day under its own header and
 * exposed as a group named by it. The list draws the time column and a tone dot; the host
 * draws the entry with `renderItem`. Entries can expand in place (`renderDetail`) and be
 * selected for a side card (`selectedId`, `onSelect`). Paging is the host's: the list shows
 * a "Show older" button while `hasMore`, and the host appends the next page to `items`.
 *
 * @example
 * ```tsx
 * <TimelineList
 *   items={events}
 *   getId={(e) => e.id}
 *   getTimestamp={(e) => e.occurredAt}
 *   getTone={(e) => (e.failed ? 'error' : 'ok')}
 *   renderItem={(e) => <Typography>{e.title}</Typography>}
 *   timeZone="Europe/Berlin"
 *   hasMore={page.hasMore}
 *   loadingMore={isFetchingNextPage}
 *   onLoadMore={fetchNextPage}
 * />
 * ```
 */
export function TimelineList<T>({
  items,
  getId,
  getTimestamp,
  renderItem,
  getTone,
  renderDetail,
  hasDetail,
  locale: localeProp,
  timeZone: timeZoneProp,
  formatDayLabel,
  formatTime,
  selectedId,
  onSelect,
  hasMore = false,
  loadingMore = false,
  onLoadMore,
  loading = false,
  error,
  onRetry,
  labels: labelOverrides,
  slots,
}: Readonly<TimelineListProps<T>>) {
  const labels = mergeTimelineLabels(labelOverrides);
  // `Intl` throws on null and '', which is what an unset profile field looks like.
  const locale = localeProp || undefined;
  const timeZone = timeZoneProp || undefined;
  const baseId = useId();
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set<string>());
  const [now, setNow] = useState(() => new Date());

  // A list left open past midnight has to stop calling yesterday "Today". Keeping the old
  // value while the day is the same means the check re-renders once a day, not once a minute.
  useEffect(() => {
    const timer = setInterval(() => {
      const next = new Date();
      setNow((current) => (dayKey(current, timeZone) === dayKey(next, timeZone) ? current : next));
    }, DAY_CHECK_MS);
    return () => clearInterval(timer);
  }, [timeZone]);

  const Empty = slots?.empty ?? DefaultEmpty;
  const Loading = slots?.loading ?? DefaultLoading;
  const ErrorState = slots?.error ?? DefaultError;

  const list = items ?? [];
  const hasError = Boolean(error);
  const errorView = hasError ? <ErrorState labels={labels} error={error} onRetry={onRetry} /> : null;

  const olderButton = hasMore && (
    <Box sx={{display: 'flex', justifyContent: 'center'}}>
      <Button onClick={() => onLoadMore?.()} loading={loadingMore}>
        {labels.showOlder}
      </Button>
    </Box>
  );

  if (list.length === 0) {
    if (loading) return <Loading labels={labels} />;
    // A server that filters after reading a page can return an empty one with more behind it.
    return (
      <>
        {errorView ?? <Empty labels={labels} />}
        {olderButton}
      </>
    );
  }

  const groups = groupByDay(list, getTimestamp, timeZone, now);

  const toggle = (id: string) => {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const dayLabel = (day: TimelineDay): ReactNode => {
    if (day.key === null) return labels.unknownDay;
    return formatDayLabel ? formatDayLabel(day) : defaultDayLabel(day, locale, timeZone);
  };

  return (
    <Box sx={{display: 'flex', flexDirection: 'column', gap: 2}}>
      {groups.map((group, groupIndex) => {
        const headerId = `${baseId}-day-${groupIndex}`;
        return (
          <Box key={group.day.key ?? 'undated'} role="group" aria-labelledby={headerId}>
            <Typography
              id={headerId}
              component="div"
              variant="subtitle2"
              sx={{color: 'text.secondary', px: 2, py: 1, borderBottom: 1, borderColor: 'divider'}}
            >
              {dayLabel(group.day)}
            </Typography>
            <Box component="ul" sx={{listStyle: 'none', m: 0, p: 0}}>
              {group.entries.map(({item, date}, entryIndex) => {
                const id = getId(item);
                const isSelected = selectedId != null && selectedId === id;
                const canExpand = renderDetail !== undefined && (hasDetail ? hasDetail(item) : true);
                const isExpanded = canExpand && expanded.has(id);
                // By position, not by the host's id: a space in one would split `aria-controls`.
                const contentId = `${baseId}-content-${groupIndex}-${entryIndex}`;
                const detailId = `${baseId}-detail-${groupIndex}-${entryIndex}`;
                const tone = getTone?.(item) ?? 'neutral';
                const content = renderItem(item, {date, selected: isSelected, expanded: isExpanded});

                return (
                  <Box
                    key={id}
                    component="li"
                    aria-current={(isSelected && !onSelect) || undefined}
                    sx={{borderBottom: 1, borderColor: 'divider', ...(isSelected && {bgcolor: 'action.selected'})}}
                  >
                    <Box sx={{display: 'flex', alignItems: 'flex-start', gap: 1.5, px: 2, py: 1}}>
                      <Typography
                        component="span"
                        variant="body2"
                        sx={{color: 'text.secondary', minWidth: TIME_COLUMN, flexShrink: 0}}
                      >
                        {date && (
                          <time dateTime={date.toISOString()} data-testid="timeline-time">
                            {formatTime ? formatTime(date) : defaultTime(date, locale, timeZone)}
                          </time>
                        )}
                      </Typography>
                      <Box
                        aria-hidden
                        data-tone={tone}
                        data-testid="timeline-tone"
                        sx={{
                          width: DOT_SIZE,
                          height: DOT_SIZE,
                          mt: 0.625,
                          flexShrink: 0,
                          borderRadius: '50%',
                          bgcolor: toneColor(tone),
                        }}
                      />
                      {onSelect ? (
                        <ButtonBase
                          component="div"
                          id={contentId}
                          focusRipple
                          aria-current={isSelected || undefined}
                          onClick={() => onSelect(item)}
                          sx={{
                            display: 'block',
                            flex: 1,
                            minWidth: 0,
                            textAlign: 'start',
                            borderRadius: 1,
                            '&:hover': {bgcolor: 'action.hover'},
                          }}
                        >
                          {content}
                        </ButtonBase>
                      ) : (
                        <Box id={contentId} sx={{flex: 1, minWidth: 0}}>
                          {content}
                        </Box>
                      )}
                      {canExpand && (
                        <IconButton
                          size="small"
                          aria-expanded={isExpanded}
                          aria-controls={isExpanded ? detailId : undefined}
                          aria-label={isExpanded ? labels.hideDetails : labels.showDetails}
                          aria-describedby={contentId}
                          onClick={() => toggle(id)}
                          sx={{mt: -0.5, transform: isExpanded ? 'rotate(180deg)' : 'none'}}
                        >
                          <ExpandMoreIcon fontSize="small" />
                        </IconButton>
                      )}
                    </Box>
                    {renderDetail && canExpand && (
                      <Collapse in={isExpanded} unmountOnExit>
                        <Box
                          id={detailId}
                          sx={{
                            // Lines up with the entry: the row's padding (2), its two gaps (1.5 each) and the dot.
                            pl: (theme) => `calc(${TIME_COLUMN} + ${theme.spacing(5)} + ${DOT_SIZE}px)`,
                            pr: 2,
                            pb: 1.5,
                          }}
                        >
                          {renderDetail(item)}
                        </Box>
                      </Collapse>
                    )}
                  </Box>
                );
              })}
            </Box>
          </Box>
        );
      })}
      {errorView}
      {olderButton}
    </Box>
  );
}
