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
  // `satisfies` keeps each member typed as its mock, so a test can read `store.list` unbound.
  const store = {
    list: vi.fn(
      () =>
        new Promise<SavedView[]>((resolve) => {
          resolveList = resolve;
        }),
    ),
    save: vi.fn(async (_tableId: string, view: SavedView) => view),
    remove: vi.fn(async () => undefined),
  } satisfies DataTableViewStore;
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
  // Mocks first: one test blocks the storage getter, and clear() would throw through it.
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  localStorage.clear();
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

  it('keeps the column defaults for any slice the preferences leave out', () => {
    const preferences: PersistedTableState = {
      version: 3,
      columnPinning: {start: ['name'], end: []},
      columnSizing: {name: 200},
    };
    const {result} = render({preferences});
    expect(activeTab(result)?.state).toEqual({
      ...BLANK,
      columnPinning: {start: ['name'], end: []},
      columnSizing: {name: 200},
    });
  });

  it("starts a new device on the URL's filters in its one tab", () => {
    const {result} = render({initialUrl: urlOf('status=failed&page=2')});
    expect(result.current?.record.tabs).toEqual([
      {
        id: expect.any(String),
        name: null,
        stored: false,
        state: {...BLANK, columnFilters: [{id: 'status', value: 'failed'}]},
      },
    ]);
    expect(result.current?.initial.pagination).toEqual({pageIndex: 1, pageSize: 25});
  });

  it('opens the local default in place of the first tab on a new device', () => {
    storeLocalViews([{id: 'd', name: 'Failed', isDefault: true, state: FAILED}]);
    const {result} = render();
    expect(result.current?.record).toEqual({version: 1, tabs: [tab('d', FAILED, 'Failed')], activeId: 'd'});
  });

  it('brings an open default view to the front with the changes this device made to it', () => {
    storeDevice([tab('a', BLANK), tab('d', PENDING, 'Failed')], 'a');
    storeLocalViews([{id: 'd', name: 'Failed', isDefault: true, state: FAILED}]);
    const {result} = render();
    expect(result.current?.record.tabs).toEqual([tab('a', BLANK), tab('d', PENDING, 'Failed')]);
    expect(result.current?.record.activeId).toBe('d');
    expect(result.current?.initial.columnFilters).toEqual([{id: 'status', value: ['pending']}]);
  });

  it('makes tab ids outside a secure context, where crypto has no randomUUID', () => {
    // Plain http: `getRandomValues` is there, `randomUUID` is not.
    vi.stubGlobal('crypto', {getRandomValues: crypto.getRandomValues.bind(crypto)});
    const {result} = render();
    expect(result.current?.record.activeId).toMatch(/^[0-9a-f]{32}$/);
  });

  it('reads an unreadable device record as a new device', () => {
    localStorage.setItem(getDeviceRecordStorageKey(TABLE_ID), '{not json');
    const {result} = render();
    expect(result.current?.record.tabs).toEqual([{id: expect.any(String), name: null, stored: false, state: BLANK}]);
  });

  it('opens one draft for this visit when the browser blocks storage', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('The operation is insecure.', 'SecurityError');
    });
    const {result} = render();
    expect(result.current?.record.tabs).toEqual([{id: expect.any(String), name: null, stored: false, state: BLANK}]);
    act(() => result.current?.dispatch({type: 'openDraft'}));
    expect(result.current?.record.tabs).toHaveLength(2);
    // The local store cannot list either, which is a warning, not a crash.
    await waitFor(() => expect(warn).toHaveBeenCalled());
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

  it('ignores a list() that answers after the table unmounted', async () => {
    const {store, answer} = deferredStore();
    const {apply, unmount} = render({viewStore: store});
    const written = localStorage.getItem(getDeviceRecordStorageKey(TABLE_ID));
    unmount();
    await act(async () => answer([{id: 'd', name: 'Failed', isDefault: true, state: FAILED}]));
    expect(apply).not.toHaveBeenCalled();
    expect(localStorage.getItem(getDeviceRecordStorageKey(TABLE_ID))).toBe(written);
  });

  it('does not warn about a list() that fails after the table unmounted', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    let fail: ((error: Error) => void) | undefined;
    const store: DataTableViewStore = {
      list: vi.fn(
        async () =>
          new Promise<SavedView[]>((_resolve, reject) => {
            fail = reject;
          }),
      ),
      save: vi.fn(),
      remove: vi.fn(),
    };
    const {unmount} = render({viewStore: store});
    unmount();
    await act(async () => fail?.(new Error('offline')));
    expect(warn).not.toHaveBeenCalled();
  });

  it('does nothing and warns in development when views is set without tableId', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const {result} = render({tableId: undefined});
    expect(result.current).toBeNull();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('tableId'));
    expect(localStorage).toHaveLength(0);
  });

  // The React Compiler caches the mount work on its inputs; a render with the same input object
  // takes the cached path, which a first render never reaches.
  it('keeps the record and lists once when it renders again with the same input', () => {
    storeDevice([tab('a', BLANK)], 'a');
    const {store} = deferredStore();
    const input = {
      enabled: true,
      tableId: TABLE_ID,
      viewStore: store,
      options: OPTIONS,
      initialUrl: undefined,
      preferences: null,
      apply: vi.fn(),
    };
    const {result, rerender} = renderHook(() => useSavedViews(input));
    const first = result.current;
    rerender();
    expect(result.current?.record).toBe(first?.record);
    expect(store.list).toHaveBeenCalledTimes(1);
  });

  it('lists once, and keeps a pending save on its delay, when the parent passes a new store object each render', async () => {
    vi.useFakeTimers();
    storeDevice([tab('a', BLANK)], 'a');
    const list = vi.fn(async () => [{id: 'a', name: 'a', isDefault: false, state: BLANK}]);
    const save = vi.fn(async (_tableId: string, view: SavedView) => view);
    // `viewStore={{list, save, remove}}` written inline: same members, a new object every render.
    const inline = (): DataTableViewStore => ({list, save, remove: async () => undefined});
    const {result, rerender} = renderHook(
      (viewStore: DataTableViewStore) =>
        useSavedViews({
          enabled: true,
          tableId: TABLE_ID,
          viewStore,
          options: OPTIONS,
          initialUrl: undefined,
          preferences: null,
          apply: vi.fn(),
        }),
      {initialProps: inline()},
    );
    await act(async () => undefined);
    act(() => result.current?.dispatch({type: 'update', id: 'a', state: FAILED}));

    rerender(inline());

    expect(list).toHaveBeenCalledTimes(1);
    expect(save).not.toHaveBeenCalled();
    // Async, so the save the timer sends settles inside act.
    await act(async () => {
      vi.advanceTimersByTime(800);
    });
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('does nothing when views is off', () => {
    const {result} = render({enabled: false});
    expect(result.current).toBeNull();
    expect(localStorage).toHaveLength(0);
  });
});

describe('useSavedViews, back and forward', () => {
  it('lets the tab in front take a layout change under the same query', () => {
    storeDevice([tab('a', FAILED), tab('b', PENDING)], 'a');
    const {result, apply} = render({viewStore: deferredStore().store});
    const reordered: SavedViewState = {...FAILED, columnOrder: ['created']};

    act(() => result.current?.follow(reordered, 0));

    expect(result.current?.record.tabs).toEqual([tab('a', reordered), tab('b', PENDING)]);
    expect(apply).not.toHaveBeenCalled();
  });

  it('brings the open tab that holds the query to the front, with its own layout, at the page given', () => {
    storeDevice([tab('a', FAILED), tab('b', PENDING)], 'a');
    const {result, apply} = render({viewStore: deferredStore().store});

    act(() => result.current?.follow({...BLANK, columnFilters: PENDING.columnFilters}, 3));

    expect(result.current?.record).toEqual({version: 1, tabs: [tab('a', FAILED), tab('b', PENDING)], activeId: 'b'});
    expect(apply).toHaveBeenCalledWith(
      expect.objectContaining({columnOrder: ['name'], pagination: {pageIndex: 3, pageSize: 25}}),
    );
  });

  it('opens a draft for a query whose tab has since closed, when no open tab holds it', () => {
    storeDevice([tab('a', FAILED), tab('b', BLANK)], 'a');
    const {result} = render({viewStore: deferredStore().store});
    act(() => result.current?.dispatch({type: 'activate', id: 'b'}));
    act(() => result.current?.dispatch({type: 'update', id: 'b', state: PENDING}));
    act(() => result.current?.dispatch({type: 'close', id: 'b'}));

    act(() => result.current?.follow(PENDING, 0));

    expect(result.current?.record.tabs).toEqual([
      tab('a', FAILED),
      {id: expect.any(String), name: null, stored: false, state: PENDING},
    ]);
  });

  it('steps the tab in front back to an earlier query it wrote, rather than opening a draft', () => {
    storeDevice([tab('a', BLANK)], 'a');
    const {result} = render({viewStore: deferredStore().store});
    act(() => result.current?.dispatch({type: 'update', id: 'a', state: FAILED}));

    act(() => result.current?.follow(BLANK, 0));

    expect(result.current?.record.tabs).toEqual([tab('a', BLANK)]);
  });

  it('forgets the tab behind all but the last 50 queries', () => {
    storeDevice([tab('a', BLANK)], 'a');
    const {result} = render({viewStore: deferredStore().store});
    for (let step = 1; step <= 50; step += 1) {
      act(() => result.current?.dispatch({type: 'update', id: 'a', state: {...BLANK, globalFilter: `step ${step}`}}));
    }

    act(() => result.current?.follow(BLANK, 0));

    expect(result.current?.record.tabs).toHaveLength(2);
    expect(activeTab(result)).toMatchObject({name: null, state: BLANK});
  });

  it('opens a draft for a query no open tab holds, and leaves the open tabs as they were', () => {
    storeDevice([tab('a', FAILED)], 'a');
    const {result, apply} = render({viewStore: deferredStore().store});
    const searched: SavedViewState = {...FAILED, globalFilter: 'acme'};

    act(() => result.current?.follow(searched, 0));

    expect(result.current?.record.tabs).toEqual([
      tab('a', FAILED),
      {id: expect.any(String), name: null, stored: false, state: searched},
    ]);
    expect(activeTab(result)?.state).toEqual(searched);
    expect(apply).not.toHaveBeenCalled();
  });
});

describe('useSavedViews, an edit the page closed on', () => {
  const storedRecord = () => JSON.parse(localStorage.getItem(getDeviceRecordStorageKey(TABLE_ID)) ?? 'null') as unknown;

  it('keeps an edit the store never got, and sends it again on the next visit', async () => {
    storeDevice([tab('a', BLANK)], 'a');
    const first = deferredStore();
    // The page went away before the save could land.
    first.store.save.mockImplementation(() => new Promise<SavedView>(() => undefined));
    const {result, unmount} = render({viewStore: first.store});
    act(() => result.current?.dispatch({type: 'update', id: 'a', state: FAILED}));
    unmount();

    const second = deferredStore();
    const {result: again} = render({viewStore: second.store});
    await act(async () => {
      second.answer([{id: 'a', name: 'a', isDefault: false, state: BLANK}]);
    });

    expect(activeTab(again)?.state).toEqual(FAILED);
    expect(second.store.save).toHaveBeenCalledWith(TABLE_ID, {id: 'a', name: 'a', isDefault: false, state: FAILED});
  });

  it('keeps an unsent edit as a draft when the view was deleted elsewhere, rather than recreating it', async () => {
    const record = {version: 1, tabs: [tab('v', FAILED)], activeId: 'v', unsaved: ['v']};
    localStorage.setItem(getDeviceRecordStorageKey(TABLE_ID), JSON.stringify(record));
    const {store, answer} = deferredStore();
    const {result} = render({viewStore: store});
    await act(async () => {
      answer([]);
    });

    expect(store.save).not.toHaveBeenCalled();
    expect(activeTab(result)).toMatchObject({id: 'v', stored: false, state: FAILED});
    expect(storedRecord()).not.toHaveProperty('unsaved');
  });

  it('sends a pending edit when the page is hidden, and forgets it once the store has it', async () => {
    storeDevice([tab('a', BLANK)], 'a');
    const {store} = deferredStore();
    const {result} = render({viewStore: store});
    act(() => result.current?.dispatch({type: 'update', id: 'a', state: FAILED}));
    expect(storedRecord()).toMatchObject({unsaved: ['a']});

    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });

    expect(store.save).toHaveBeenCalledWith(TABLE_ID, {id: 'a', name: 'a', isDefault: false, state: FAILED});
    await waitFor(() => expect(storedRecord()).not.toHaveProperty('unsaved'));
  });
});
