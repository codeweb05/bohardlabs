import type {RowAction} from './types';

export function visibleRowActions<TData>(
  row: TData,
  rowActions: readonly RowAction<TData>[] | undefined,
): readonly RowAction<TData>[] | undefined {
  return rowActions?.filter((action) => {
    if (typeof action.hidden === 'function') {
      return !action.hidden(row);
    }
    return !action.hidden;
  });
}

export function isRowActionDisabled<TData>(row: TData, action: RowAction<TData>): boolean {
  if (typeof action.disabled === 'function') {
    return action.disabled(row);
  }
  return action.disabled ?? false;
}

/** Why `action` is unavailable on `row`: `undefined` while it is enabled, or when no reason is given. */
export function rowActionDisabledReason<TData>(row: TData, action: RowAction<TData>): string | undefined {
  if (!isRowActionDisabled(row, action)) return undefined;
  const reason = typeof action.disabledReason === 'function' ? action.disabledReason(row) : action.disabledReason;
  // An empty string would draw an empty line and an empty description.
  return reason || undefined;
}
