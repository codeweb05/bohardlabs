/** One day of the timeline, as handed to `formatDayLabel`. */
export interface TimelineDay {
  /**
   * The calendar day in the list's time zone, as `YYYY-MM-DD`. `null` for the group of
   * entries whose timestamp is missing or could not be read.
   */
  readonly key: string | null;
  /** An instant inside the day (its first entry's timestamp), for formatting. `null` when `key` is. */
  readonly date: Date | null;
  /**
   * Whole calendar days between this day and today, in the list's time zone: `0` is today,
   * `1` yesterday, a negative number a day still to come. `null` when `key` is.
   */
  readonly daysAgo: number | null;
}

export interface TimelineEntry<T> {
  readonly item: T;
  /** The parsed timestamp, or `null` when it is missing or invalid. */
  readonly date: Date | null;
}

export interface TimelineDayGroup<T> {
  readonly day: TimelineDay;
  readonly entries: readonly TimelineEntry<T>[];
}

const DAY_MS = 86_400_000;

export function parseTimestamp(value: string | null | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * The calendar day an instant falls on in `timeZone`, as `YYYY-MM-DD`. The locale here only
 * picks the digits to parse; nothing formatted with it reaches the screen.
 */
export function dayKey(date: Date, timeZone: string | undefined): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const part: Record<string, string> = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${part.year}-${part.month}-${part.day}`;
}

function keyToUtc(key: string): number {
  return Date.UTC(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, Number(key.slice(8, 10)));
}

/** Whole days from `key` to `todayKey`; both are `YYYY-MM-DD`, so there is no DST to round away. */
export function daysBetween(key: string, todayKey: string): number {
  return Math.round((keyToUtc(todayKey) - keyToUtc(key)) / DAY_MS);
}

/**
 * Groups entries by calendar day in `timeZone`, keeping the order they came in: days appear
 * in the order of their first entry, and entries keep their order inside a day. A list the
 * server sorted newest first therefore reads newest first. Entries with no readable
 * timestamp go in one last group with a `null` key.
 */
export function groupByDay<T>(
  items: readonly T[],
  getTimestamp: (item: T) => string | null | undefined,
  timeZone: string | undefined,
  now: Date,
): TimelineDayGroup<T>[] {
  const todayKey = dayKey(now, timeZone);
  const groups = new Map<string, {day: TimelineDay; entries: TimelineEntry<T>[]}>();
  const undated: TimelineEntry<T>[] = [];

  for (const item of items) {
    const date = parseTimestamp(getTimestamp(item));
    if (!date) {
      undated.push({item, date: null});
      continue;
    }
    const key = dayKey(date, timeZone);
    let group = groups.get(key);
    if (!group) {
      group = {day: {key, date, daysAgo: daysBetween(key, todayKey)}, entries: []};
      groups.set(key, group);
    }
    group.entries.push({item, date});
  }

  const result: TimelineDayGroup<T>[] = [...groups.values()];
  if (undated.length > 0) result.push({day: {key: null, date: null, daysAgo: null}, entries: undated});
  return result;
}

/**
 * The day header used when the host passes no `formatDayLabel`. Today and yesterday come
 * from `Intl.RelativeTimeFormat` ("Today", "Yesterday", "Aujourd’hui"), with the first
 * letter raised; any other day is a full date in the locale. No English is built in.
 */
export function defaultDayLabel(day: TimelineDay, locale: string | undefined, timeZone: string | undefined): string {
  if (!day.date) return '';
  if (day.daysAgo === 0 || day.daysAgo === 1) {
    const text = new Intl.RelativeTimeFormat(locale, {numeric: 'auto'}).format(day.daysAgo === 0 ? 0 : -1, 'day');
    return text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
  }
  return new Intl.DateTimeFormat(locale, {
    timeZone,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(day.date);
}

/** The time column's text when the host passes no `formatTime`: hours and minutes in the locale. */
export function defaultTime(date: Date, locale: string | undefined, timeZone: string | undefined): string {
  return new Intl.DateTimeFormat(locale, {timeZone, hour: 'numeric', minute: '2-digit'}).format(date);
}
