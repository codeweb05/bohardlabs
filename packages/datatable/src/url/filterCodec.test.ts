import {describe, expect, it} from 'vitest';

import type {FilterOption, FilterType} from '../types';
import {decodeFilter, encodeFilter} from './filterCodec';

function roundTrip(type: FilterType, value: unknown, options?: readonly FilterOption[]): unknown {
  const text = encodeFilter(type, value);
  expect(text).toBeDefined();
  return decodeFilter(type, text ?? '', options).value;
}

const STATUS: readonly FilterOption[] = [
  {label: 'Pending', value: 'pending'},
  {label: 'Failed', value: 'failed'},
  {label: 'Odd, one', value: 'a,b\\c'},
];

describe('filterCodec, round trips', () => {
  it('round-trips a text filter', () => {
    expect(encodeFilter('text', 'acme corp')).toBe('acme corp');
    expect(roundTrip('text', 'acme corp')).toBe('acme corp');
  });

  it('round-trips a single select', () => {
    expect(encodeFilter('select', 'pending')).toBe('pending');
    expect(roundTrip('select', 'pending', STATUS)).toBe('pending');
  });

  it('round-trips a multi select', () => {
    expect(encodeFilter('select', ['pending', 'failed'])).toBe('pending,failed');
    expect(roundTrip('select', ['pending', 'failed'], STATUS)).toEqual(['pending', 'failed']);
  });

  it('round-trips a select whose option values are numbers', () => {
    const options = [
      {label: 'One', value: 1},
      {label: 'Two', value: 2},
      {label: 'Yes', value: true},
    ];
    expect(roundTrip('select', [1, 2], options)).toEqual([1, 2]);
    expect(roundTrip('select', true, options)).toBe(true);
  });

  it('round-trips a boolean', () => {
    expect(roundTrip('boolean', true)).toBe(true);
    expect(roundTrip('boolean', false)).toBe(false);
  });

  it('round-trips a number', () => {
    expect(encodeFilter('number', 10)).toBe('10');
    expect(roundTrip('number', 10)).toBe(10);
    expect(roundTrip('number', [10, 50])).toEqual([10, 50]);
  });

  it('round-trips a number range with open ends', () => {
    expect(encodeFilter('number', [10, null])).toBe('10..');
    expect(encodeFilter('number', [null, 50])).toBe('..50');
    expect(roundTrip('number', [10, null])).toEqual([10, null]);
    expect(roundTrip('number', [null, -5.5])).toEqual([null, -5.5]);
  });

  it('round-trips a date', () => {
    expect(roundTrip('date', '2026-11-30')).toBe('2026-11-30');
    expect(encodeFilter('date', {from: '2026-11-01', to: '2026-11-30'})).toBe('2026-11-01..2026-11-30');
    expect(roundTrip('date', {from: '2026-11-01', to: '2026-11-30'})).toEqual({from: '2026-11-01', to: '2026-11-30'});
  });

  it('round-trips a date range with open ends', () => {
    expect(encodeFilter('date', {from: '2026-11-01'})).toBe('2026-11-01..');
    expect(roundTrip('date', {from: '2026-11-01'})).toEqual({from: '2026-11-01'});
    expect(roundTrip('date', {to: '2026-11-30'})).toEqual({to: '2026-11-30'});
  });

  it('round-trips a custom JSON value', () => {
    const value = {range: [1, 2], label: 'a,b'};
    expect(roundTrip('custom', value)).toEqual(value);
  });

  it('escapes commas and backslashes inside select tokens', () => {
    expect(encodeFilter('select', ['a,b\\c', 'pending'])).toBe('a\\,b\\\\c,pending');
    expect(roundTrip('select', ['a,b\\c', 'pending'], STATUS)).toEqual(['a,b\\c', 'pending']);
  });
});

describe('filterCodec, nothing to write', () => {
  it.each<[FilterType, unknown]>([
    ['text', ''],
    ['text', 5],
    ['select', ''],
    ['select', []],
    ['select', [{}]],
    ['select', null],
    ['boolean', 'true'],
    ['number', Number.NaN],
    ['number', '10'],
    ['number', [1]],
    ['number', [null, null]],
    ['number', ['1', 2]],
    ['number', [1, Number.POSITIVE_INFINITY]],
    ['date', ''],
    ['date', 5],
    ['date', []],
    ['date', {}],
    ['date', {from: 1, to: 2}],
    ['custom', undefined],
    ['custom', () => 1],
    ['custom', 10n],
  ])('writes nothing for a %s filter of %o', (type, value) => {
    expect(encodeFilter(type, value)).toBeUndefined();
  });
});

describe('filterCodec, unreadable text', () => {
  it('reports an empty value', () => {
    expect(decodeFilter('text', '', undefined)).toEqual({problems: ['empty']});
  });

  it('keeps select tokens as text when the column has no options yet', () => {
    expect(decodeFilter('select', 'x', undefined)).toEqual({value: 'x', problems: []});
    expect(decodeFilter('select', 'x,y', [])).toEqual({value: ['x', 'y'], problems: []});
  });

  it('reports select tokens with no option', () => {
    expect(decodeFilter('select', 'nope', STATUS)).toEqual({problems: ['no option "nope"']});
  });

  it('reads a boolean only from true or false', () => {
    expect(decodeFilter('boolean', 'yes', undefined)).toEqual({problems: ['not true or false']});
  });

  it.each(['abc', '1..x', 'x..1', '..'])('reports %s as not a number', (raw) => {
    expect(decodeFilter('number', raw, undefined)).toEqual({problems: ['not a number']});
  });

  it('reports an empty date range', () => {
    expect(decodeFilter('date', '..', undefined)).toEqual({problems: ['an empty date range']});
  });

  it('reports broken JSON', () => {
    expect(decodeFilter('custom', '{', undefined)).toEqual({problems: ['not valid JSON']});
  });
});
