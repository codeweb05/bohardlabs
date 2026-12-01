import type {MuiPickersAdapter, PickerValidDate} from '@mui/x-date-pickers/models';

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME = /^(\d{2}):(\d{2})$/;

const pad = (value: number, length = 2) => String(value).padStart(length, '0');

function dateParts(value: unknown): [number, number, number] | null {
  if (typeof value !== 'string') return null;
  const match = DATE.exec(value);
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  // A UTC date is used only to check the calendar (is there a 30 February?), never shown.
  // `setUTCFullYear` rather than `Date.UTC`, which reads years 0 to 99 as 1900 to 1999: a
  // picker reports year 0002 while the user is still typing 2026.
  const check = new Date(0);
  check.setUTCFullYear(year, month - 1, day);
  return check.getUTCFullYear() === year && check.getUTCMonth() === month - 1 && check.getUTCDate() === day
    ? [year, month, day]
    : null;
}

function timeParts(value: unknown): [number, number] | null {
  if (typeof value !== 'string') return null;
  const match = TIME.exec(value);
  if (!match) return null;
  const [hours, minutes] = [Number(match[1]), Number(match[2])];
  return hours < 24 && minutes < 60 ? [hours, minutes] : null;
}

export function isDateString(value: unknown): value is string {
  return dateParts(value) !== null;
}

export function isTimeString(value: unknown): value is string {
  return timeParts(value) !== null;
}

/**
 * Builds the adapter's date for a calendar day, at local midnight. Setting the parts one by
 * one avoids `adapter.date(iso)`, which date-fns reads as UTC and so shows as the day before
 * anywhere west of Greenwich.
 */
export function dateFromString(adapter: MuiPickersAdapter, value: string | null): PickerValidDate | null {
  const parts = dateParts(value);
  if (!parts) return null;
  const [year, month, day] = parts;
  const start = adapter.startOfYear(adapter.setYear(adapter.date(), year));
  return adapter.setDate(adapter.setMonth(start, month - 1), day);
}

export function dateToString(adapter: MuiPickersAdapter, date: PickerValidDate | null): string | null {
  if (date === null || !adapter.isValid(date)) return null;
  return `${pad(adapter.getYear(date), 4)}-${pad(adapter.getMonth(date) + 1)}-${pad(adapter.getDate(date))}`;
}

/**
 * Builds the adapter's date for a time of day. The day is fixed, 1 January 2000, because a
 * clock change on the current day skips an hour: 02:30 would come back as 03:30.
 */
export function timeFromString(adapter: MuiPickersAdapter, value: string | null): PickerValidDate | null {
  const parts = timeParts(value);
  if (!parts) return null;
  const day = adapter.startOfYear(adapter.setYear(adapter.date(), 2000));
  return adapter.setMinutes(adapter.setHours(day, parts[0]), parts[1]);
}

export function timeToString(adapter: MuiPickersAdapter, date: PickerValidDate | null): string | null {
  if (date === null || !adapter.isValid(date)) return null;
  return `${pad(adapter.getHours(date))}:${pad(adapter.getMinutes(date))}`;
}

// An ISO 8601 instant: a date, a time to the minute or finer, and a zone (`Z` or an offset).
const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/;

function instantDate(value: unknown): Date | null {
  if (typeof value !== 'string' || !INSTANT.test(value)) return null;
  // `Date` rolls 30 February over to 2 March; the calendar check refuses it first.
  if (!dateParts(value.slice(0, 10))) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function isInstantString(value: unknown): value is string {
  return instantDate(value) !== null;
}

/**
 * Builds the adapter's date for an instant, in the browser's time zone. The parts come from
 * a JS `Date` and are set one by one, the way `dateFromString` does, so the result is the
 * same under every adapter whatever it does with a string.
 */
export function instantFromString(adapter: MuiPickersAdapter, value: string | null): PickerValidDate | null {
  const date = instantDate(value);
  if (!date) return null;
  const start = adapter.startOfYear(adapter.setYear(adapter.date(), date.getFullYear()));
  const day = adapter.setDate(adapter.setMonth(start, date.getMonth()), date.getDate());
  return adapter.setMinutes(adapter.setHours(day, date.getHours()), date.getMinutes());
}

/**
 * The instant a picker's local date and time stand for, as `toISOString()` writes it: UTC,
 * with seconds and milliseconds at zero.
 */
export function instantToString(adapter: MuiPickersAdapter, date: PickerValidDate | null): string | null {
  if (date === null || !adapter.isValid(date)) return null;
  // `setFullYear` rather than the constructor, which reads years 0 to 99 as 1900 to 1999.
  const local = new Date(2000, 0, 1, 0, 0, 0, 0);
  local.setFullYear(adapter.getYear(date), adapter.getMonth(date), adapter.getDate(date));
  local.setHours(adapter.getHours(date), adapter.getMinutes(date), 0, 0);
  return local.toISOString();
}
