import {describe, expect, it} from 'vitest';

import {dropStaleColumns, readPinning, toColumnPreferences} from './preferences';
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

describe('readPinning', () => {
  it('reads start and end unchanged', () => {
    expect(readPinning({start: ['a'], end: ['z']})).toEqual({start: ['a'], end: ['z']});
  });

  it("reads 1.x's left and right as start and end", () => {
    expect(readPinning({left: ['a'], right: ['z']})).toEqual({start: ['a'], end: ['z']});
  });

  it.each([
    {name: 'no side at all', value: {}, expected: {start: [], end: []}},
    {name: 'no end side', value: {start: ['a']}, expected: {start: ['a'], end: []}},
    {name: 'no start side', value: {end: ['z']}, expected: {start: [], end: ['z']}},
    {name: 'no left side', value: {right: ['z']}, expected: {start: [], end: ['z']}},
  ])('reads a pinning with $name, as empty on the missing side', ({value, expected}) => {
    expect(readPinning(value)).toEqual(expected);
  });

  it('prefers start and end where both names for a side are given', () => {
    expect(readPinning({start: ['a'], left: ['b'], end: [], right: ['c']})).toEqual({start: ['a'], end: []});
  });

  it.each([
    {name: 'a side that is a string', value: {left: 'a'}},
    {name: 'a side holding a number', value: {start: ['a'], end: [3]}},
    {name: 'a side that is null', value: {start: null}},
    {name: 'a list', value: [['a'], []]},
    {name: 'null', value: null},
    {name: 'a string', value: 'start'},
  ])('rejects a pinning value with $name', ({value}) => {
    expect(readPinning(value)).toBeNull();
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
