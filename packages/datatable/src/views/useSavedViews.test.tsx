/**
 * Which tab a table opens on, and what happens when the store answers: the load order from
 * the URL down to the stored preferences, and the reconcile after `list()`.
 */
import {act, renderHook, waitFor} from '@testing-library/react';
import {afterEach, describe, expect, it, vi} from 'vitest';

import {getDeviceRecordStorageKey, getSavedViewsStorageKey} from '../storage/storageKey';
import type {
  DataTableColumnDef,
  DataTableViewStore,
  PersistedTableState,
  RowData,
  SavedView,
  SavedViewState,
} from '../types';
import {parseTableSearch, urlFilterColumns} from '../url/searchCodec';
import type {InitialUrl} from '../url/useUrlState';
import type {DeviceRecord, DeviceTab} from './deviceRecord';
import {useSavedViews, type UseSavedViewsOptions} from './useSavedViews';
import type {ViewOptions} from './viewState';

const TABLE_ID = 'views-table';

const columns: readonly DataTableColumnDef<RowData>[] = [
  {
    id: 'status',
    header: 'Status',
    filterConfig: {
      type: 'select',
      options: [
        {label: 'Pending', value: 'pending'},
        {label: 'Failed', value: 'failed'},
      ],
    },
  },
  {id: 'name', header: 'Name', filterConfig: {type: 'text'}},
  {id: 'created', header: 'Created'},
];

const OPTIONS: ViewOptions<RowData> = {
  columns,
  defaults: {
    sorting: [],
    pageSize: 25,
    layout: {columnOrder: [], columnPinning: {start: [], end: []}, columnVisibility: {}},
  },
};

const BLANK: SavedViewState = {version: 1, sorting: [], columnFilters: [], globalFilter: '', pageSize: 25};
const FAILED: SavedViewState = {...BLANK, columnFilters: [{id: 'status', value: ['failed']}]};
const PENDING: SavedViewState = {...BLANK, columnFilters: [{id: 'status', value: ['pending']}], columnOrder: ['name']};

const tab = (id: string, state: SavedViewState, name: string | null = id): DeviceTab => ({
  id,
  name,
  stored: name !== null,
  state,
});

function storeDevice(tabs: DeviceTab[], activeId: string): void {
  const record: DeviceRecord = {version: 1, tabs, activeId};
  localStorage.setItem(getDeviceRecordStorageKey(TABLE_ID), JSON.stringify(record));
}

function storeLocalViews(views: SavedView[]): void {
  localStorage.setItem(getSavedViewsStorageKey(TABLE_ID), JSON.stringify({version: 1, views}));
}

function urlOf(search: string): InitialUrl {
  return {
    search: parseTableSearch(new URLSearchParams(search), OPTIONS),
    ownedFilterIds: new Set(urlFilterColumns(columns).map(({id}) => id)),
  };
}

/** A remote store whose `list()` resolves when the test says so. */
function deferredStore() {
  let resolveList: ((views: SavedView[]) => void) | undefined;
  const store: DataTableViewStore = {
    list: vi.fn(
      () =>
        new Promise<SavedView[]>((resolve) => {
          resolveList = resolve;
        }),
    ),
    save: vi.fn(async (_tableId: string, view: SavedView) => view),
    remove: vi.fn(async () => undefined),
  };
  return {store, answer: (views: SavedView[]) => resolveList?.(views)};
}

function render(overrides: Partial<UseSavedViewsOptions<RowData>> = {}) {
  const apply = vi.fn();
  const utils = renderHook(() =>
    useSavedViews({
      enabled: true,
      tableId: TABLE_ID,
      viewStore: undefined,
      options: OPTIONS,
      initialUrl: undefined,
      preferences: null,
      apply,
      ...overrides,
    }),
  );
  return {...utils, apply};
}

const activeTab = (result: {current: ReturnType<typeof useSavedViews>}) =>
  result.current?.record.tabs.find(({id}) => id === result.current?.record.activeId);

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('useSavedViews', () => {
  it('activates the open tab whose key matches the URL', () => {
    storeDevice([tab('a', BLANK), tab('b', FAILED)], 'a');
    const {result} = render({initialUrl: urlOf('status=failed&page=3')});
    expect(result.current?.record.activeId).toBe('b');
    expect(result.current?.record.tabs).toHaveLength(2);
    // The page comes from the URL; the rest is the tab's.
    expect(result.current?.initial.pagination).toEqual({pageIndex: 2, pageSize: 25});
    expect(result.current?.initial.columnFilters).toEqual([{id: 'status', value: ['failed']}]);
  });

  it("opens a draft with the URL's filters on the current layout when no tab matches", () => {
    storeDevice([tab('a', PENDING)], 'a');
    const {result} = render({initialUrl: urlOf('status=failed')});
    const active = activeTab(result);
    expect(result.current?.record.tabs).toHaveLength(2);
    expect(active).toMatchObject({name: null, stored: false});
    // The codec reads one select token back as a plain value (filterCodec: "round-trips a single select").
    expect(active?.state).toEqual({...PENDING, columnFilters: [{id: 'status', value: 'failed'}]});
    expect(result.current?.initial.columnOrder).toEqual(['name']);
  });

  it('opens the default view when the URL holds no owned key', () => {
    storeDevice([tab('a', BLANK)], 'a');
    storeLocalViews([{id: 'd', name: 'Failed', isDefault: true, state: FAILED}]);
    const {result} = render();
    expect(result.current?.record.tabs.map(({id}) => id)).toEqual(['a', 'd']);
    expect(result.current?.record.activeId).toBe('d');
    expect(result.current?.initial.columnFilters).toEqual([{id: 'status', value: ['failed']}]);
  });

  it('falls back to the last active tab', () => {
    storeDevice([tab('a', BLANK), tab('b', FAILED)], 'b');
    const {result} = render();
    expect(result.current?.record.activeId).toBe('b');
    expect(result.current?.initial.columnFilters).toEqual([{id: 'status', value: ['failed']}]);
  });

  it('seeds the first tab ever from the stored preferences, not the column defaults', () => {
    const preferences: PersistedTableState = {
      version: 3,
      sorting: [{id: 'name', desc: false}],
      columnFilters: [{id: 'status', value: ['pending']}],
      pageSize: 50,
      columnOrder: ['name', 'status'],
      columnVisibility: {created: false},
      density: 'compact',
    };
    const {result} = render({preferences});
    expect(result.current?.record.tabs).toEqual([
      {
        id: expect.any(String),
        name: null,
        stored: false,
        state: {
          version: 1,
          sorting: [{id: 'name', desc: false}],
          columnFilters: [{id: 'status', value: ['pending']}],
          globalFilter: '',
          pageSize: 50,
          columnOrder: ['name', 'status'],
          columnVisibility: {created: false},
        },
      },
    ]);
    // Written at once, so the next mount finds the same tab.
    expect(JSON.parse(localStorage.getItem(getDeviceRecordStorageKey(TABLE_ID)) ?? 'null')).toEqual(
      result.current?.record,
    );
  });

  it('renders from the cached tab state before list() resolves', () => {
    storeDevice([tab('a', FAILED)], 'a');
    const {store} = deferredStore();
    const {result} = render({viewStore: store});
    expect(store.list).toHaveBeenCalledWith(TABLE_ID);
    expect(result.current?.initial.columnFilters).toEqual([{id: 'status', value: ['failed']}]);
    expect(result.current?.views).toEqual([]);
  });

  it('replaces a cached view with the server copy after list() unless it has unsaved changes', async () => {
    storeDevice([tab('a', BLANK), tab('b', BLANK)], 'a');
    const {store, answer} = deferredStore();
    const {result, apply} = render({viewStore: store});
    // `b` changed on this device before the server answered, so its local copy wins.
    act(() => result.current?.dispatch({type: 'update', id: 'b', state: PENDING}));
    await act(async () => {
      answer([
        {id: 'a', name: 'Failed', isDefault: false, state: FAILED},
        {id: 'b', name: 'b', isDefault: false, state: FAILED},
      ]);
    });
    expect(result.current?.record.tabs).toEqual([tab('a', FAILED, 'Failed'), tab('b', PENDING)]);
    expect(result.current?.views.map(({id}) => id)).toEqual(['a', 'b']);
    // `a` is in front, so the table takes the server copy.
    expect(apply).toHaveBeenCalledWith(expect.objectContaining({columnFilters: [{id: 'status', value: ['failed']}]}));
  });

  it('keeps a tab open as a draft when its view is gone from the server', async () => {
    storeDevice([tab('a', FAILED, 'Failed')], 'a');
    const {store, answer} = deferredStore();
    const {result} = render({viewStore: store});
    await act(async () => answer([]));
    expect(result.current?.record.tabs).toEqual([{id: 'a', name: 'Failed', stored: false, state: FAILED}]);
  });

  it('switches a new device to the remote default view once list() resolves', async () => {
    const {store, answer} = deferredStore();
    const {result, apply} = render({viewStore: store});
    expect(result.current?.record.tabs).toHaveLength(1);
    await act(async () => answer([{id: 'd', name: 'Failed', isDefault: true, state: FAILED}]));
    // The provisional draft was never touched, so the default takes its place.
    expect(result.current?.record.tabs).toEqual([tab('d', FAILED, 'Failed')]);
    expect(apply).toHaveBeenCalledWith(expect.objectContaining({columnFilters: [{id: 'status', value: ['failed']}]}));
  });

  it('keeps the cache and warns when list() rejects', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    storeDevice([tab('a', FAILED)], 'a');
    const store: DataTableViewStore = {
      list: vi.fn(async () => Promise.reject(new Error('offline'))),
      save: vi.fn(),
      remove: vi.fn(),
    };
    const {result} = render({viewStore: store});
    await waitFor(() => expect(warn).toHaveBeenCalled());
    expect(result.current?.record.tabs).toEqual([tab('a', FAILED)]);
  });

  it('does nothing and warns in development when views is set without tableId', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const {result} = render({tableId: undefined});
    expect(result.current).toBeNull();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('tableId'));
    expect(localStorage).toHaveLength(0);
  });

  it('does nothing when views is off', () => {
    const {result} = render({enabled: false});
    expect(result.current).toBeNull();
    expect(localStorage).toHaveLength(0);
  });
});
