import {AdapterDateFns} from '@mui/x-date-pickers/AdapterDateFns';
import {AdapterDayjs} from '@mui/x-date-pickers/AdapterDayjs';
import type {MuiPickersAdapter} from '@mui/x-date-pickers/models';

import {
  dateFromString,
  dateToString,
  instantFromString,
  instantToString,
  isDateString,
  isInstantString,
  isTimeString,
  timeFromString,
  timeToString,
} from './dateStrings.js';

describe('isDateString and isTimeString', () => {
  it.each([
    ['2026-03-09', true],
    ['2024-02-29', true],
    ['0002-05-04', true],
    ['2026-02-29', false],
    ['2026-13-40', false],
    ['2026-3-9', false],
    [null, false],
  ])('isDateString(%s) is %s', (value, expected) => {
    expect(isDateString(value)).toBe(expected);
  });

  it.each([
    ['00:00', true],
    ['23:59', true],
    ['24:00', false],
    ['9:30', false],
  ])('isTimeString(%s) is %s', (value, expected) => {
    expect(isTimeString(value)).toBe(expected);
  });
});

describe.each([
  ['date-fns', new AdapterDateFns()],
  ['dayjs', new AdapterDayjs()],
])('conversion under %s', (_name, adapter) => {
  it('round-trips a date string without moving the day', () => {
    expect(dateToString(adapter, dateFromString(adapter, '2026-03-09'))).toBe('2026-03-09');
    expect(dateToString(adapter, dateFromString(adapter, '2026-12-31'))).toBe('2026-12-31');
  });

  it('reads a day that does not exist as null', () => {
    expect(dateFromString(adapter, '2026-02-30')).toBeNull();
    expect(dateFromString(adapter, 'garbage')).toBeNull();
  });

  it('round-trips a time string', () => {
    expect(timeToString(adapter, timeFromString(adapter, '07:05'))).toBe('07:05');
  });

  it('round-trips a time the clock skips today', () => {
    // 02:30 does not exist in Los Angeles on 2027-03-14, the day the clocks go forward.
    const zone = process.env.TZ;
    process.env.TZ = 'America/Los_Angeles';
    vi.useFakeTimers({toFake: ['Date']});
    vi.setSystemTime(new Date('2027-03-14T20:00:00Z'));
    try {
      expect(timeToString(adapter, timeFromString(adapter, '02:30'))).toBe('02:30');
    } finally {
      vi.useRealTimers();
      process.env.TZ = zone;
    }
  });

  it('writes an invalid date as null', () => {
    expect(dateToString(adapter, adapter.date('not a date'))).toBeNull();
  });

  it('writes a cleared or invalid time as null', () => {
    expect(timeToString(adapter, null)).toBeNull();
    expect(timeToString(adapter, adapter.date('not a time'))).toBeNull();
  });

  it('reads a time that is not on the clock as null', () => {
    expect(timeFromString(adapter, '24:00')).toBeNull();
    expect(timeFromString(adapter, null)).toBeNull();
  });
});

describe('isInstantString', () => {
  it.each([
    ['2026-03-09T14:30:00.000Z', true],
    ['2026-03-09T14:30Z', true],
    ['2026-03-09T14:30:15+05:30', true],
    ['2026-02-30T10:00:00.000Z', false],
    ['2026-03-09T25:00:00.000Z', false],
    ['2026-03-09T14:30:00', false],
    ['2026-03-09', false],
    [null, false],
  ])('isInstantString(%s) is %s', (value, expected) => {
    expect(isInstantString(value)).toBe(expected);
  });
});

// Typed as the generic adapter, the way a field receives it, so its date type is one type.
const INSTANT_ADAPTERS: [string, MuiPickersAdapter][] = [
  ['date-fns', new AdapterDateFns()],
  ['dayjs', new AdapterDayjs()],
];

describe.each(INSTANT_ADAPTERS)('instant conversion under %s', (_name, adapter) => {
  it('shows an instant at the local time it stands for', () => {
    const local = new Date(2026, 2, 9, 14, 30);
    const date = instantFromString(adapter, local.toISOString());
    expect(date).not.toBeNull();
    if (date === null) return;
    expect([adapter.getYear(date), adapter.getMonth(date), adapter.getDate(date)]).toEqual([2026, 2, 9]);
    expect([adapter.getHours(date), adapter.getMinutes(date)]).toEqual([14, 30]);
  });

  it('round-trips an instant to the minute, as UTC', () => {
    const instant = new Date(2026, 10, 30, 23, 45).toISOString();
    expect(instantToString(adapter, instantFromString(adapter, instant))).toBe(instant);
  });

  it('drops the seconds', () => {
    const withSeconds = new Date(2026, 2, 9, 14, 30, 59, 120).toISOString();
    expect(instantToString(adapter, instantFromString(adapter, withSeconds))).toBe(
      new Date(2026, 2, 9, 14, 30).toISOString(),
    );
  });

  it('reads anything else as null', () => {
    expect(instantFromString(adapter, null)).toBeNull();
    expect(instantFromString(adapter, '2026-03-09')).toBeNull();
    expect(instantToString(adapter, null)).toBeNull();
  });
});
