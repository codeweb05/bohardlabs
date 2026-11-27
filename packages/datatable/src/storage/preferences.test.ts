import {describe, expect, it} from 'vitest';

import {dropStaleColumns, toColumnPreferences} from './preferences';
import type {ColumnLayout} from './preferences';

const DEFAULTS: ColumnLayout = {
  columnOrder: [],
  columnPinning: {start: [], end: []},
  columnVisibility: {notes: false},
};

describe('toColumnPreferences', () => {
  it('keeps only the visibility that differs from the default', () => {
    const preferences = toColumnPreferences(
      {...DEFAULTS, columnVisibility: {notes: false, status: true, total: false}},
      DEFAULTS,
    );

    // `notes` is hidden by default and `status` visible by default: neither is a choice.
    expect(preferences.columnVisibility).toEqual({total: false});
  });

  it('keeps a default-hidden column the user showed', () => {
    const preferences = toColumnPreferences({...DEFAULTS, columnVisibility: {notes: true}}, DEFAULTS);

    expect(preferences.columnVisibility).toEqual({notes: true});
  });

  it('leaves out an order and a pinning equal to the defaults', () => {
    const preferences = toColumnPreferences({...DEFAULTS, columnPinning: {start: [], end: []}}, DEFAULTS);

    // An own `undefined`, so a write merged over the stored entry clears it.
    expect(preferences).toHaveProperty('columnOrder', undefined);
    expect(preferences).toHaveProperty('columnPinning', undefined);
  });

  it('keeps an order and a pinning the user changed', () => {
    const preferences = toColumnPreferences(
      {...DEFAULTS, columnOrder: ['total', 'status'], columnPinning: {start: ['total'], end: []}},
      DEFAULTS,
    );

    expect(preferences.columnOrder).toEqual(['total', 'status']);
    expect(preferences.columnPinning).toEqual({start: ['total'], end: []});
  });

  it('keeps a right pinning that differs from defaults with no right side', () => {
    const preferences = toColumnPreferences(
      {...DEFAULTS, columnPinning: {start: [], end: ['total']}},
      {
        ...DEFAULTS,
        columnPinning: {start: ['total'], end: []},
      },
    );

    expect(preferences.columnPinning).toEqual({start: [], end: ['total']});
  });
});

describe('dropStaleColumns', () => {
  const IDS = ['status', 'total'];

  it('drops every layout entry for a column the table no longer has', () => {
    const state = dropStaleColumns(
      {
        pageSize: 50,
        columnOrder: ['gone', 'total', 'status'],
        columnPinning: {start: ['gone', 'status'], end: ['total', 'gone']},
        columnSizing: {gone: 200, total: 120},
        columnVisibility: {gone: false, status: false},
      },
      IDS,
    );

    expect(state).toEqual({
      pageSize: 50,
      columnOrder: ['total', 'status'],
      columnPinning: {start: ['status'], end: ['total']},
      columnSizing: {total: 120},
      columnVisibility: {status: false},
    });
  });

  it('passes an entry with no column layout through', () => {
    const state = dropStaleColumns({density: 'compact'}, IDS);

    expect(state.density).toBe('compact');
    expect(state.columnOrder).toBeUndefined();
    expect(state.columnPinning).toBeUndefined();
    expect(state.columnSizing).toBeUndefined();
    expect(state.columnVisibility).toBeUndefined();
  });
});
