import type {ColumnPinningState} from '@tanstack/react-table';

import {isDevelopment} from './isDevelopment';
import {readPinning} from './storage/preferences';
import type {DataTableProps, RowData} from './types';

let warnedLegacyShape = false;

/**
 * The `initialColumnPinning` prop as the table's `{start, end}` state: a side left out is
 * empty, and 1.x's `{left, right}` is read as `{start, end}` until 3.0, with one warning per
 * page load in development.
 */
export function readInitialPinning(value: DataTableProps<RowData>['initialColumnPinning']): ColumnPinningState {
  if (value && ('left' in value || 'right' in value) && !warnedLegacyShape && isDevelopment()) {
    warnedLegacyShape = true;
    console.warn(
      '@vt-labs/datatable: initialColumnPinning takes {start, end} since 2.0. {left, right} still works and is removed in 3.0.',
    );
  }
  return readPinning(value) ?? {start: [], end: []};
}
