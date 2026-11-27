import {isDevelopment} from './isDevelopment';
import type {DataTableColumnDef, RowData} from './types';

const warnedColumns = new Set<string>();

/**
 * A column as react-table 9 reads it: 1.x's `sortingFn` becomes `sortFn` until 3.0, with one
 * warning per column id per page load in development. A `sortFn` of the column's own wins.
 */
export function readSortingFn<TData extends RowData>(column: DataTableColumnDef<TData>): DataTableColumnDef<TData> {
  const {sortingFn, ...rest} = column;
  if (sortingFn === undefined) return rest;
  if (!warnedColumns.has(column.id) && isDevelopment()) {
    warnedColumns.add(column.id);
    console.warn(
      `@vt-labs/datatable: column "${column.id}" sets sortingFn, which is sortFn since 2.0. sortingFn still works and is removed in 3.0.`,
    );
  }
  return rest.sortFn === undefined ? {...rest, sortFn: sortingFn} : rest;
}
