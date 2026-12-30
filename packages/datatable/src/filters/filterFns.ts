import {constructFilterFn, filterFn_inNumberRange} from '@tanstack/react-table';
import type {FilterFn, Row} from '@tanstack/react-table';
import dayjs from 'dayjs';
import customParseFormat from 'dayjs/plugin/customParseFormat.js';

import type {DataTableFeatures} from '../core/features';
import type {DataTableColumnDef, RowData} from '../types';

dayjs.extend(customParseFormat);

/**
 * TanStack's `inNumberRange`, which is also its automatic choice for a number column, reads
 * the filter value as `[min, max]` and throws on a lone number. One value here means
 * "equals": it is what a number filter stores in single mode, what `?amount=5` in the URL
 * decodes to, and what a text box over a number column types.
 */
export const inNumberRange = constructFilterFn({
  ...filterFn_inNumberRange,
  resolveFilterValue: (value: unknown) =>
    filterFn_inNumberRange.resolveFilterValue?.(Array.isArray(value) ? value : [value, value]),
});

/**
 * A dropdown picks one of a known set, so the row has to hold that value, not merely
 * contain it. TanStack's automatic choice for a string column is a substring match, under
 * which choosing "Open" also keeps every row that is "Reopened". Case is still ignored,
 * as it was.
 */
function matchesOption<TData extends RowData>(
  row: Row<DataTableFeatures, TData>,
  columnId: string,
  filterValue: unknown,
): boolean {
  const cell = String(row.getValue(columnId) ?? '').toLowerCase();
  const wanted = Array.isArray(filterValue) ? filterValue : [filterValue];
  return wanted.some((value) => String(value).toLowerCase() === cell);
}

/**
 * The date filter stores `{from, to}` strings (or one string, in single mode) written in
 * `dateFormats.value`. No built-in TanStack filter understands that shape: the automatic
 * one compares the cell against the object and every row drops out.
 *
 * Compared by calendar day, both ends included. A row with no readable date is not in any
 * range.
 */
function withinDates<TData extends RowData>(valueFormat: string): FilterFn<DataTableFeatures, TData> {
  return (row, columnId, filterValue: unknown) => {
    const raw: unknown = row.getValue(columnId);
    if (raw == null || raw === '') return false;
    const cell = dayjs(raw as dayjs.ConfigType);
    if (!cell.isValid()) return false;

    if (typeof filterValue === 'string') return cell.isSame(dayjs(filterValue, valueFormat), 'day');

    const {from, to} = (filterValue ?? {}) as {from?: string; to?: string};
    if (from && cell.isBefore(dayjs(from, valueFormat), 'day')) return false;
    return !(to && cell.isAfter(dayjs(to, valueFormat), 'day'));
  };
}

/**
 * The client-side match for a column whose filter control stores something TanStack's
 * automatic choice gets wrong. `undefined` leaves the automatic choice in place, as it does
 * for a column with no accessor, which has no value to match.
 */
export function defaultFilterFn<TData extends RowData>(
  column: DataTableColumnDef<TData>,
  valueFormat: string,
): FilterFn<DataTableFeatures, TData> | undefined {
  if (column.accessorKey === undefined && column.accessorFn === undefined) return undefined;
  const type = column.filterConfig?.type;
  if (type === 'select') return matchesOption;
  if (type === 'date') return withinDates<TData>(valueFormat);
  return undefined;
}
