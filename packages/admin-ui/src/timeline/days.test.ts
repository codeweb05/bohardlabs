import {describe, expect, it} from 'vitest';

import {dayKey, daysBetween, defaultDayLabel, defaultTime, groupByDay, parseTimestamp} from './days.js';

interface Row {
  readonly id: string;
  readonly at: string | null;
}

const NOW = new Date('2026-03-10T12:00:00Z');

describe('parseTimestamp', () => {
  it('reads an ISO string and rejects what it cannot read', () => {
    expect(parseTimestamp('2026-03-10T08:00:00Z')?.toISOString()).toBe('2026-03-10T08:00:00.000Z');
    expect(parseTimestamp('not a date')).toBeNull();
    expect(parseTimestamp('')).toBeNull();
    expect(parseTimestamp(null)).toBeNull();
    expect(parseTimestamp(undefined)).toBeNull();
  });
});

describe('dayKey', () => {
  it('names the calendar day in the given time zone', () => {
    const instant = new Date('2026-03-10T23:30:00Z');
    expect(dayKey(instant, 'UTC')).toBe('2026-03-10');
    expect(dayKey(instant, 'Asia/Kolkata')).toBe('2026-03-11');
    expect(dayKey(instant, 'America/New_York')).toBe('2026-03-10');
  });
});

describe('daysBetween', () => {
  it('counts whole calendar days, across a month end and a DST change', () => {
    expect(daysBetween('2026-03-10', '2026-03-10')).toBe(0);
    expect(daysBetween('2026-03-09', '2026-03-10')).toBe(1);
    expect(daysBetween('2026-02-28', '2026-03-02')).toBe(2);
    expect(daysBetween('2026-03-07', '2026-03-09')).toBe(2);
    expect(daysBetween('2026-03-11', '2026-03-10')).toBe(-1);
  });
});

describe('groupByDay', () => {
  it('groups by day in the time zone, keeping the order entries came in', () => {
    const rows: Row[] = [
      {id: 'a', at: '2026-03-10T09:00:00Z'},
      {id: 'b', at: '2026-03-10T01:00:00Z'},
      {id: 'c', at: '2026-03-09T20:00:00Z'},
      {id: 'd', at: '2026-03-01T20:00:00Z'},
    ];

    const groups = groupByDay(rows, (r) => r.at, 'UTC', NOW);

    expect(groups.map((g) => g.day.key)).toEqual(['2026-03-10', '2026-03-09', '2026-03-01']);
    expect(groups.map((g) => g.day.daysAgo)).toEqual([0, 1, 9]);
    expect(groups[0]?.entries.map((e) => e.item.id)).toEqual(['a', 'b']);
    expect(groups[0]?.day.date?.toISOString()).toBe('2026-03-10T09:00:00.000Z');
  });

  it('moves the day boundary with the time zone', () => {
    const rows: Row[] = [{id: 'a', at: '2026-03-10T01:00:00Z'}];
    expect(groupByDay(rows, (r) => r.at, 'America/Los_Angeles', NOW)[0]?.day.key).toBe('2026-03-09');
  });

  it('puts entries without a readable time in one last group', () => {
    const rows: Row[] = [
      {id: 'x', at: null},
      {id: 'a', at: '2026-03-10T09:00:00Z'},
      {id: 'y', at: 'garbage'},
    ];

    const groups = groupByDay(rows, (r) => r.at, 'UTC', NOW);

    expect(groups).toHaveLength(2);
    expect(groups[1]?.day).toEqual({key: null, date: null, daysAgo: null});
    expect(groups[1]?.entries.map((e) => e.item.id)).toEqual(['x', 'y']);
  });

  it('returns no groups for no items', () => {
    expect(groupByDay<Row>([], (r) => r.at, 'UTC', NOW)).toEqual([]);
  });
});

describe('defaultDayLabel', () => {
  const day = (daysAgo: number, iso: string) => ({key: iso.slice(0, 10), date: new Date(iso), daysAgo});

  it('says today and yesterday through Intl, capitalised', () => {
    expect(defaultDayLabel(day(0, '2026-03-10T09:00:00Z'), 'en-US', 'UTC')).toBe('Today');
    expect(defaultDayLabel(day(1, '2026-03-09T09:00:00Z'), 'en-US', 'UTC')).toBe('Yesterday');
    expect(defaultDayLabel(day(1, '2026-03-09T09:00:00Z'), 'de-DE', 'UTC')).toBe('Gestern');
  });

  it('gives any other day as a full date in the locale', () => {
    expect(defaultDayLabel(day(9, '2026-03-01T09:00:00Z'), 'en-US', 'UTC')).toBe('Sunday, March 1, 2026');
  });

  it('returns nothing for the undated group', () => {
    expect(defaultDayLabel({key: null, date: null, daysAgo: null}, 'en-US', 'UTC')).toBe('');
  });
});

describe('defaultTime', () => {
  it('formats hours and minutes in the locale and time zone', () => {
    const instant = new Date('2026-03-10T14:05:00Z');
    expect(defaultTime(instant, 'en-GB', 'UTC')).toBe('14:05');
    expect(defaultTime(instant, 'en-GB', 'Asia/Kolkata')).toBe('19:35');
  });
});
