import type {ColumnOrderState, ColumnPinningState, ColumnVisibilityState} from '@tanstack/react-table';

import type {PersistedTableState} from '../types';

/**
 * The shape version written into every entry. An entry without it was written by an earlier
 * build, which stored the whole resolved column layout, defaults included. Such an entry is
 * read as preferences and written back once in this shape. Version 2 is the same shape with
 * pinning stored as 1.x's `{left, right}`, which `readPinning` reads as `{start, end}`.
 */
export const PERSISTED_STATE_VERSION = 3;

/** The column layout the column defs and the `initial*` props declare, or the user changed. */
export interface ColumnLayout {
  readonly columnOrder: ColumnOrderState;
  readonly columnPinning: ColumnPinningState;
  readonly columnVisibility: ColumnVisibilityState;
}

function readSide(value: unknown): string[] | null {
  if (value === undefined) return [];
  return Array.isArray(value) && value.every((id): id is string => typeof id === 'string') ? value : null;
}

/**
 * A pinning as `{start, end}`, read from either that shape or 1.x's `{left, right}`, with a
 * missing side read as empty. `null` when it is not an object or a side is not a list of
 * column ids. Where both names for a side are given, `start` and `end` win.
 */
export function readPinning(value: unknown): ColumnPinningState | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const {start, end, left, right} = value as Partial<Record<'start' | 'end' | 'left' | 'right', unknown>>;
  const startIds = readSide(start === undefined ? left : start);
  const endIds = readSide(end === undefined ? right : end);
  return startIds && endIds && {start: startIds, end: endIds};
}

function pinnedIds(pinning: ColumnPinningState): string {
  return JSON.stringify([pinning.start, pinning.end]);
}

/**
 * What the user chose, and nothing the defaults already say. A column whose visibility
 * matches its default is left out, and so are an order or a pinning equal to the default
 * one, so a default changed in a later release still reaches the users who never touched
 * it. `undefined` rather than a missing key: a write is merged over the stored entry on
 * unmount, and only an own `undefined` clears what was there.
 */
export function toColumnPreferences(layout: ColumnLayout, defaults: ColumnLayout): Partial<ColumnLayout> {
  return {
    columnVisibility: Object.fromEntries(
      Object.entries(layout.columnVisibility).filter(
        ([id, visible]) => visible !== (defaults.columnVisibility[id] ?? true),
      ),
    ),
    columnOrder:
      JSON.stringify(layout.columnOrder) === JSON.stringify(defaults.columnOrder) ? undefined : layout.columnOrder,
    columnPinning:
      pinnedIds(layout.columnPinning) === pinnedIds(defaults.columnPinning) ? undefined : layout.columnPinning,
  };
}

/**
 * The stored entry without the columns the table no longer has, so a renamed or removed
 * column falls back to its default instead of leaving a blank or a stray width behind.
 */
export function dropStaleColumns(state: PersistedTableState, columnIds: readonly string[]): PersistedTableState {
  const known = new Set(columnIds);
  const isKnown = (id: string) => known.has(id);
  const pick = <TValue>(map: Record<string, TValue> | undefined) =>
    map && Object.fromEntries(Object.entries(map).filter(([id]) => isKnown(id)));
  const {columnOrder, columnSizing, columnVisibility} = state;
  const columnPinning = readPinning(state.columnPinning);

  return {
    ...state,
    columnSizing: pick(columnSizing),
    columnVisibility: pick(columnVisibility),
    columnOrder: columnOrder?.filter(isKnown),
    columnPinning: columnPinning
      ? {start: columnPinning.start.filter(isKnown), end: columnPinning.end.filter(isKnown)}
      : undefined,
  };
}
