/**
 * Unit tests for `getInitialServerState`.
 *
 * This helper is the seam between localStorage and the first list query a page
 * fires, so every branch here is a "wrong page size on first paint" bug waiting to
 * happen. It also has to survive hand-edited / corrupted storage without throwing,
 * because a throw at this point takes the whole route down before it renders.
 */
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

import {getInitialServerState} from './getInitialServerState';
import {getViewsStorageKey, getSavedViewsStorageKey, getTableStateStorageKey} from './storage/storageKey';
import {DEFAULT_PAGE_SIZE, type DataTableColumnDef, type PersistedTableState, type ServerTableState} from './types';

const TABLE_ID = 'server-state-table';

const defaults: ServerTableState = {
  pagination: {pageIndex: 0, pageSize: 50},
  sorting: [],
  columnFilters: [],
  globalFilter: '',
};

function seed(state: unknown) {
  localStorage.setItem(getTableStateStorageKey(TABLE_ID), JSON.stringify(state));
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('getInitialServerState', () => {
  describe('fallbacks', () => {
    it('returns the defaults when no tableId is given', () => {
      expect(getInitialServerState(undefined, defaults)).toEqual(defaults);
    });

    it('returns the defaults when nothing is persisted', () => {
      expect(getInitialServerState(TABLE_ID, defaults)).toEqual(defaults);
    });

    it('returns the defaults when the stored entry is not valid JSON', () => {
      localStorage.setItem(getTableStateStorageKey(TABLE_ID), '{not json');

      expect(getInitialServerState(TABLE_ID, defaults)).toEqual(defaults);
    });

    it('returns the defaults when localStorage itself throws', () => {
      // Safari private mode and storage-blocked browsers throw on read.
      vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
        throw new Error('SecurityError');
      });

      expect(getInitialServerState(TABLE_ID, defaults)).toEqual(defaults);
    });
  });

  describe('persisted values', () => {
    it('restores every persisted slice', () => {
      const persisted: PersistedTableState = {
        pageIndex: 3,
        pageSize: 25,
        sorting: [{id: 'name', desc: true}],
        columnFilters: [{id: 'status', value: 'ACTIVE'}],
        globalFilter: 'acme',
      };
      seed(persisted);

      expect(getInitialServerState(TABLE_ID, defaults)).toEqual({
        pagination: {pageIndex: 3, pageSize: 25},
        sorting: [{id: 'name', desc: true}],
        columnFilters: [{id: 'status', value: 'ACTIVE'}],
        globalFilter: 'acme',
      });
    });

    it('falls back per-slice, keeping the valid ones', () => {
      seed({pageSize: 25, sorting: 'not-an-array'});

      expect(getInitialServerState(TABLE_ID, defaults)).toEqual({
        pagination: {pageIndex: 0, pageSize: 25},
        sorting: [],
        columnFilters: [],
        globalFilter: '',
      });
    });

    it('keeps an empty string global filter rather than treating it as absent', () => {
      seed({globalFilter: ''});

      expect(getInitialServerState(TABLE_ID, {...defaults, globalFilter: 'fallback'}).globalFilter).toBe('');
    });
  });

  describe('rejects nonsense page values', () => {
    it.each([
      ['a negative page index', {pageIndex: -1}],
      ['a fractional page index', {pageIndex: 1.5}],
      ['a string page index', {pageIndex: '2'}],
      ['a NaN page index', {pageIndex: Number.NaN}],
    ])('ignores %s', (_label, stored) => {
      seed(stored);

      expect(getInitialServerState(TABLE_ID, defaults).pagination.pageIndex).toBe(0);
    });

    it.each([
      ['a zero page size', {pageSize: 0}],
      ['a negative page size', {pageSize: -25}],
      ['a fractional page size', {pageSize: 12.5}],
      ['a string page size', {pageSize: '25'}],
    ])('ignores %s', (_label, stored) => {
      seed(stored);

      expect(getInitialServerState(TABLE_ID, defaults).pagination.pageSize).toBe(50);
    });

    it('accepts page index zero', () => {
      seed({pageIndex: 0, pageSize: 10});

      expect(getInitialServerState(TABLE_ID, {...defaults, pagination: {pageIndex: 4, pageSize: 50}})).toMatchObject({
        pagination: {pageIndex: 0, pageSize: 10},
      });
    });
  });

  describe('rejects nonsense filter values', () => {
    it('ignores a non-array sorting value', () => {
      seed({sorting: {id: 'name'}});

      expect(getInitialServerState(TABLE_ID, defaults).sorting).toEqual([]);
    });

    it('ignores a non-array columnFilters value', () => {
      seed({columnFilters: 'status=ACTIVE'});

      expect(getInitialServerState(TABLE_ID, defaults).columnFilters).toEqual([]);
    });

    it('ignores a non-string globalFilter value', () => {
      seed({globalFilter: 42});

      expect(getInitialServerState(TABLE_ID, defaults).globalFilter).toBe('');
    });

    it.each<unknown>([null, 7, 'name', [], {desc: true}])(
      'skips a stored entry of %j that names no column and keeps the next',
      (entry) => {
        seed({sorting: [entry, {id: 'name', desc: true}], columnFilters: [entry, {id: 'status', value: 'PAID'}]});
        const columns: DataTableColumnDef<{id: string}>[] = [
          {id: 'name', header: 'Name'},
          {id: 'status', header: 'Status'},
        ];

        // Views on, so the stale-column pass reads every entry's id as well.
        for (const options of [undefined, {views: true, columns}]) {
          const state = getInitialServerState(TABLE_ID, defaults, options);
          expect(state.sorting).toEqual([{id: 'name', desc: true}]);
          expect(state.columnFilters).toEqual([{id: 'status', value: 'PAID'}]);
        }
      },
    );

    it('falls back to the provided defaults, not to empty values', () => {
      seed({sorting: null, columnFilters: null, globalFilter: null});

      const seededDefaults: ServerTableState = {
        pagination: {pageIndex: 0, pageSize: 50},
        sorting: [{id: 'createdAt', desc: true}],
        columnFilters: [{id: 'status', value: 'PENDING'}],
        globalFilter: 'seed',
      };

      expect(getInitialServerState(TABLE_ID, seededDefaults)).toEqual(seededDefaults);
    });
  });

  it('fills the slices missing from partial defaults', () => {
    expect(getInitialServerState(TABLE_ID, {sorting: [{id: 'total', desc: true}]})).toEqual({
      pagination: {pageIndex: 0, pageSize: DEFAULT_PAGE_SIZE},
      sorting: [{id: 'total', desc: true}],
      columnFilters: [],
      globalFilter: '',
    });
  });

  it('starts every slice empty when no defaults are given', () => {
    expect(getInitialServerState(undefined, {})).toEqual({
      pagination: {pageIndex: 0, pageSize: DEFAULT_PAGE_SIZE},
      sorting: [],
      columnFilters: [],
      globalFilter: '',
    });
  });

  it('reads the key that useTableStatePersistence writes', () => {
    // The seed and the persist path must agree on the storage key or the whole
    // "no redundant first fetch" guarantee silently stops working.
    seed({pageSize: 10});

    expect(localStorage.getItem(getTableStateStorageKey(TABLE_ID))).not.toBeNull();
    expect(getInitialServerState(TABLE_ID, defaults).pagination.pageSize).toBe(10);
  });

  describe('the URL', () => {
    interface Order {
      readonly id: string;
      readonly status: string;
      readonly [key: string]: unknown;
    }
    const columns: DataTableColumnDef<Order>[] = [
      {
        id: 'status',
        accessorKey: 'status',
        header: 'Status',
        filterConfig: {type: 'select', options: [{label: 'Paid', value: 'PAID'}]},
      },
    ];

    it('seeds from the URL when search holds an owned key', () => {
      seed({pageSize: 10, sorting: [{id: 'status', desc: true}], globalFilter: 'stored'});

      expect(
        getInitialServerState(TABLE_ID, defaults, {search: new URLSearchParams('status=PAID&page=3&ref=x'), columns}),
      ).toEqual({
        // The URL decides every slice: the page size it does not hold is the default, not the stored 10.
        pagination: {pageIndex: 2, pageSize: 50},
        sorting: [],
        columnFilters: [{id: 'status', value: 'PAID'}],
        globalFilter: '',
      });
    });

    it('falls through to storage when search holds no owned key', () => {
      seed({pageSize: 10});

      expect(
        getInitialServerState(TABLE_ID, defaults, {search: new URLSearchParams('ref=x'), columns}).pagination,
      ).toEqual({pageIndex: 0, pageSize: 10});
    });

    it('reads the URL without a tableId', () => {
      expect(
        getInitialServerState(undefined, defaults, {search: new URLSearchParams('q=late'), columns}).globalFilter,
      ).toBe('late');
    });

    it('ignores search when columns are missing, with a dev warning', () => {
      vi.stubEnv('NODE_ENV', 'development');
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

      expect(getInitialServerState(TABLE_ID, defaults, {search: new URLSearchParams('q=late')})).toEqual(defaults);
      expect(warn).toHaveBeenCalledWith(
        '[DataTable] getInitialServerState was given a search but no columns, so it ignored the URL.',
      );
      vi.unstubAllEnvs();
    });

    it('does not warn about missing columns in production', () => {
      vi.stubEnv('NODE_ENV', 'production');
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

      expect(getInitialServerState(TABLE_ID, defaults, {search: new URLSearchParams('q=late')})).toEqual(defaults);
      expect(warn).not.toHaveBeenCalled();
      vi.unstubAllEnvs();
    });

    it('is unchanged when the options are omitted', () => {
      seed({pageIndex: 1, pageSize: 10, globalFilter: 'stored'});

      expect(getInitialServerState(TABLE_ID, defaults, {})).toEqual(getInitialServerState(TABLE_ID, defaults));
      expect(getInitialServerState(TABLE_ID, defaults)).toEqual({
        pagination: {pageIndex: 1, pageSize: 10},
        sorting: [],
        columnFilters: [],
        globalFilter: 'stored',
      });
    });
  });

  describe('with views', () => {
    const tab = (id: string, pageSize: number, globalFilter: string) => ({
      id,
      name: id,
      stored: true,
      state: {version: 1, sorting: [], columnFilters: [], globalFilter, pageSize},
    });

    function seedDevice(activeId: string) {
      localStorage.setItem(
        getViewsStorageKey(TABLE_ID),
        JSON.stringify({version: 1, tabs: [tab('first', 10, 'one'), tab('second', 20, 'two')], activeId}),
      );
    }

    it("seeds the first query from the device record's active tab", () => {
      seed({pageIndex: 3, pageSize: 100, globalFilter: 'stored'});
      seedDevice('second');

      expect(getInitialServerState(TABLE_ID, defaults, {views: true})).toEqual({
        pagination: {pageIndex: 0, pageSize: 20},
        sorting: [],
        columnFilters: [],
        globalFilter: 'two',
      });
    });

    it('takes the local default view ahead of the last active tab', () => {
      seedDevice('second');
      localStorage.setItem(
        getSavedViewsStorageKey(TABLE_ID),
        JSON.stringify({version: 1, views: [{...tab('first', 10, 'one'), isDefault: true}]}),
      );

      expect(getInitialServerState(TABLE_ID, defaults, {views: true}).globalFilter).toBe('one');
    });

    it('takes the default from its open tab, with the changes this device made to it', () => {
      seedDevice('second');
      localStorage.setItem(
        getSavedViewsStorageKey(TABLE_ID),
        JSON.stringify({version: 1, views: [{...tab('first', 10, 'server'), isDefault: true}]}),
      );

      expect(getInitialServerState(TABLE_ID, defaults, {views: true}).globalFilter).toBe('one');
    });

    it('takes a default not open on this device as the store has it', () => {
      seedDevice('second');
      localStorage.setItem(
        getSavedViewsStorageKey(TABLE_ID),
        JSON.stringify({version: 1, views: [{...tab('third', 30, 'three'), isDefault: true}]}),
      );

      expect(getInitialServerState(TABLE_ID, defaults, {views: true}).globalFilter).toBe('three');
    });

    it('reads an unreadable device record as no tab, and keeps the defaults', () => {
      localStorage.setItem(getViewsStorageKey(TABLE_ID), '{not json');

      expect(getInitialServerState(TABLE_ID, defaults, {views: true})).toEqual(
        getInitialServerState(TABLE_ID, defaults),
      );
    });

    it('reads no tab without a tableId, since views are kept under one', () => {
      seedDevice('second');

      expect(getInitialServerState(undefined, defaults, {views: true})).toEqual(
        getInitialServerState(undefined, defaults),
      );
    });

    it('starts a first visit from the stored entry, at page 1', () => {
      seed({pageIndex: 3, pageSize: 100, globalFilter: 'stored'});

      expect(getInitialServerState(TABLE_ID, defaults, {views: true})).toEqual({
        pagination: {pageIndex: 0, pageSize: 100},
        sorting: [],
        columnFilters: [],
        globalFilter: 'stored',
      });
    });
  });
});
