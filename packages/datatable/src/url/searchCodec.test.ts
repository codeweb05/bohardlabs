import {describe, expect, it} from 'vitest';

import type {DataTableColumnDef, RowData} from '../types';
import {ownedKeys, parseTableSearch, serializeTableSearch, type TableSearchOptions} from './searchCodec';

type Payment = RowData & {readonly status: string; readonly amount: number};

const columns: readonly DataTableColumnDef<Payment>[] = [
  {
    id: 'status',
    header: 'Status',
    enableFiltering: true,
    filterConfig: {
      type: 'select',
      options: [
        {label: 'Pending', value: 'pending'},
        {label: 'Failed', value: 'failed'},
      ],
    },
  },
  {id: 'amount', header: 'Amount', filterConfig: {type: 'number'}},
  {id: 'created', header: 'Created'},
  {id: 'name', header: 'Name', enableFiltering: false, filterConfig: {type: 'text'}},
  {id: 'fixed', header: 'Fixed', enableSorting: false},
  {id: 'page', header: 'Page', filterConfig: {type: 'text'}},
];

const options: TableSearchOptions<Payment> = {columns, defaults: {sorting: [], pageSize: 25}};

describe('serializeTableSearch', () => {
  it('writes sort as comma-separated ids with a minus for descending', () => {
    const params = serializeTableSearch(
      {
        sorting: [
          {id: 'created', desc: true},
          {id: 'name', desc: false},
        ],
      },
      options,
    );
    expect(params.get('sort')).toBe('-created,name');
  });

  it('writes page 1-based and omits page 1', () => {
    expect(serializeTableSearch({pagination: {pageIndex: 1, pageSize: 25}}, options).toString()).toBe('page=2');
    expect(serializeTableSearch({pagination: {pageIndex: 0, pageSize: 25}}, options).toString()).toBe('');
  });

  it('omits sort and size equal to their defaults', () => {
    const withDefaults = {columns, defaults: {sorting: [{id: 'created', desc: true}], pageSize: 10}};
    expect(
      serializeTableSearch(
        {sorting: [{id: 'created', desc: true}], pagination: {pageIndex: 0, pageSize: 10}},
        withDefaults,
      ).toString(),
    ).toBe('');
    expect(serializeTableSearch({pagination: {pageIndex: 0, pageSize: 50}}, {columns}).toString()).toBe('');
    expect(serializeTableSearch({pagination: {pageIndex: 0, pageSize: 100}}, {columns}).toString()).toBe('size=100');
  });

  it('writes an explicit no-sort over a non-empty default as an empty sort', () => {
    const withDefault = {columns, defaults: {sorting: [{id: 'created', desc: true}]}};
    const params = serializeTableSearch({sorting: []}, withDefault);
    expect(params.toString()).toBe('sort=');
    expect(parseTableSearch(params, withDefault).state.sorting).toEqual([]);
  });

  it('omits an empty search', () => {
    expect(serializeTableSearch({globalFilter: ''}, options).toString()).toBe('');
    expect(serializeTableSearch({globalFilter: 'acme'}, options).toString()).toBe('q=acme');
  });

  it('gives no key to a column without filterConfig or not filterable', () => {
    const params = serializeTableSearch(
      {
        columnFilters: [
          {id: 'created', value: 'x'},
          {id: 'name', value: 'x'},
          {id: 'status', value: 'pending'},
        ],
      },
      options,
    );
    expect(params.toString()).toBe('status=pending');
    expect(ownedKeys(columns)).toEqual(new Set(['q', 'sort', 'page', 'size', 'status', 'amount']));
  });

  it('leaves a column whose id is a reserved key out of the URL', () => {
    const params = serializeTableSearch(
      {columnFilters: [{id: 'page', value: 'three'}], pagination: {pageIndex: 2, pageSize: 25}},
      options,
    );
    expect(params.toString()).toBe('page=3');
    expect(parseTableSearch(params, options).state.columnFilters).toBeUndefined();
  });

  it('skips a filter value it cannot write', () => {
    expect(serializeTableSearch({columnFilters: [{id: 'amount', value: 'lots'}]}, options).toString()).toBe('');
  });

  it('writes keys in a fixed order: search, sort, filters by column, page, size', () => {
    const params = serializeTableSearch(
      {
        pagination: {pageIndex: 1, pageSize: 10},
        columnFilters: [
          {id: 'amount', value: [1, null]},
          {id: 'status', value: 'failed'},
        ],
        sorting: [{id: 'amount', desc: false}],
        globalFilter: 'acme',
      },
      options,
    );
    expect([...params.keys()]).toEqual(['q', 'sort', 'status', 'amount', 'page', 'size']);
  });
});

describe('parseTableSearch', () => {
  it('round-trips a full state', () => {
    const state = {
      globalFilter: 'acme',
      sorting: [{id: 'amount', desc: true}],
      columnFilters: [
        {id: 'status', value: ['pending', 'failed']},
        {id: 'amount', value: [10, 50]},
      ],
      pagination: {pageIndex: 3, pageSize: 100},
    };
    expect(parseTableSearch(serializeTableSearch(state, options), options)).toEqual({
      state,
      keptLocal: [],
      ignored: [],
    });
  });

  it('parse returns only the slices present', () => {
    expect(parseTableSearch(new URLSearchParams('status=failed&other=1'), options).state).toEqual({
      columnFilters: [{id: 'status', value: 'failed'}],
    });
    expect(parseTableSearch(new URLSearchParams('q='), options).state).toEqual({globalFilter: ''});
    expect(parseTableSearch(new URLSearchParams(''), options).state).toEqual({});
  });

  it('parse reads a missing page as absent, not as page 1', () => {
    expect(parseTableSearch(new URLSearchParams('q=x'), options).state.pagination).toBeUndefined();
    expect(parseTableSearch(new URLSearchParams('size=10'), options).state.pagination).toEqual({
      pageIndex: 0,
      pageSize: 10,
    });
    expect(parseTableSearch(new URLSearchParams('page=2'), options).state.pagination).toEqual({
      pageIndex: 1,
      pageSize: 25,
    });
    expect(parseTableSearch(new URLSearchParams('page=2'), {columns}).state.pagination).toEqual({
      pageIndex: 1,
      pageSize: 50,
    });
  });
});

const more: TableSearchOptions<Payment> = {
  columns: [
    ...columns,
    {id: 'ref', header: 'Ref', filterConfig: {type: 'text'}},
    {id: 'meta', header: 'Meta', filterConfig: {type: 'custom'}},
    {id: 'due', header: 'Due', filterConfig: {type: 'date'}},
    {id: 'paid', header: 'Paid', filterConfig: {type: 'boolean'}},
  ],
  defaults: {pageSize: 25},
};

describe('the cap, the marker and unreadable input', () => {
  it('writes a value over 200 characters as the kept-locally marker', () => {
    const long = 'x'.repeat(201);
    const params = serializeTableSearch({globalFilter: long, columnFilters: [{id: 'ref', value: long}]}, more);
    expect(params.toString()).toBe('q=%7E&ref=%7E');
    const atCap = 'x'.repeat(200);
    expect(serializeTableSearch({columnFilters: [{id: 'ref', value: atCap}]}, more).get('ref')).toBe(atCap);
  });

  it('reports a kept-locally key in keptLocal and not in state', () => {
    expect(parseTableSearch(new URLSearchParams('ref=~&q=~&status=pending'), more)).toEqual({
      state: {columnFilters: [{id: 'status', value: 'pending'}]},
      keptLocal: ['q', 'ref'],
      ignored: [],
    });
  });

  it('escapes a literal value starting with a tilde', () => {
    for (const value of ['~', '~abc', String.raw`\~x`, String.raw`\\~`]) {
      const params = serializeTableSearch({globalFilter: value, columnFilters: [{id: 'ref', value}]}, more);
      expect(params.get('ref')).toBe(`\\${value}`);
      expect(parseTableSearch(params, more).state).toEqual({globalFilter: value, columnFilters: [{id: 'ref', value}]});
    }
    expect(parseTableSearch(new URLSearchParams('ref=a~'), more).state.columnFilters).toEqual([
      {id: 'ref', value: 'a~'},
    ]);
  });

  it('skips an unknown sort column and reports it', () => {
    expect(parseTableSearch(new URLSearchParams('sort=-nope,created,fixed,-created'), more)).toEqual({
      state: {sorting: [{id: 'created', desc: false}]},
      keptLocal: [],
      ignored: [
        {key: 'sort', reason: 'no sortable column "nope"'},
        {key: 'sort', reason: 'no sortable column "fixed"'},
        {key: 'sort', reason: '"created" twice'},
      ],
    });
    expect(parseTableSearch(new URLSearchParams('sort=nope'), more).state).toEqual({});
  });

  it('skips page=abc, page=0 and page=-1 and reports each', () => {
    for (const page of ['abc', '0', '-1', '1.5', '99999999999999999999']) {
      expect(parseTableSearch(new URLSearchParams({page}), more)).toEqual({
        state: {},
        keptLocal: [],
        ignored: [{key: 'page', reason: 'not a whole number of at least 1'}],
      });
    }
    expect(parseTableSearch(new URLSearchParams('size=0'), more).ignored).toEqual([
      {key: 'size', reason: 'not a whole number of at least 1'},
    ]);
  });

  it('skips a select token with no matching option and keeps the others', () => {
    expect(parseTableSearch(new URLSearchParams('status=pending,nope'), more)).toEqual({
      state: {columnFilters: [{id: 'status', value: ['pending']}]},
      keptLocal: [],
      ignored: [{key: 'status', reason: 'no option "nope"'}],
    });
  });

  it('skips broken JSON for a custom filter', () => {
    expect(parseTableSearch(new URLSearchParams('meta={'), more)).toEqual({
      state: {},
      keptLocal: [],
      ignored: [{key: 'meta', reason: 'not valid JSON'}],
    });
  });

  it('does not write a custom value that cannot be serialized', () => {
    const cycle: {self?: unknown} = {};
    cycle.self = cycle;
    for (const value of [10n, cycle, () => 1]) {
      const params = serializeTableSearch({columnFilters: [{id: 'meta', value}]}, more);
      expect(params.get('meta')).toBe('~');
      expect(parseTableSearch(params, more).keptLocal).toEqual(['meta']);
    }
    expect(serializeTableSearch({columnFilters: [{id: 'meta', value: undefined}]}, more).has('meta')).toBe(false);
  });

  const junk = [
    '',
    '~',
    String.raw`\~`,
    '\\',
    String.raw`\\`,
    ',',
    ',,',
    '..',
    '...',
    '-',
    '--',
    '-,',
    'NaN',
    'Infinity',
    '-0',
    '1e400',
    '9'.repeat(400),
    '{',
    '[',
    'null',
    'undefined',
    '%',
    '%E0%A4%A',
    '\u0000',
    '\uD800',
    '\u{1F642}',
    ' ',
    'true,false',
    '0x10',
    '__proto__',
  ];
  const keys = ['q', 'sort', 'page', 'size', 'status', 'amount', 'ref', 'meta', 'due', 'paid', 'created', 'other'];

  it.each(keys)('never throws on arbitrary input for %s', (key) => {
    expect(junk).toHaveLength(30);
    for (const value of junk) {
      const parsed = parseTableSearch(new URLSearchParams([[key, value]]), more);
      expect(Array.isArray(parsed.ignored)).toBe(true);
      expect(() => serializeTableSearch(parsed.state, more)).not.toThrow();
    }
  });
});
