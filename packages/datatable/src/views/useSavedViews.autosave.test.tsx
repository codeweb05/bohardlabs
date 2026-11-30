/**
 * Autosave: the device record is written at once, the store is sent a view 800 ms after the last
 * change (sooner on a switch, a close or an unmount), and the indicator follows the save.
 */
import {act, renderHook} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

import {getDeviceRecordStorageKey} from '../storage/storageKey';
import type {DataTableColumnDef, DataTableViewStore, RowData, SavedView, SavedViewState} from '../types';
import type {DeviceRecord, DeviceTab} from './deviceRecord';
import {useSavedViews} from './useSavedViews';
import type {ViewOptions} from './viewState';

const TABLE_ID = 'autosave-table';

const columns: readonly DataTableColumnDef<RowData>[] = [
  {id: 'status', header: 'Status', filterConfig: {type: 'text'}},
  {id: 'name', header: 'Name'},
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
const FAILED: SavedViewState = {...BLANK, columnFilters: [{id: 'status', value: 'failed'}]};
const SEARCHED: SavedViewState = {...BLANK, globalFilter: 'acme'};

const tab = (id: string, state: SavedViewState, name: string | null = id): DeviceTab => ({
  id,
  name,
  stored: name !== null,
  state,
});

const view = (id: string, state: SavedViewState, isDefault = false): SavedView => ({id, name: id, isDefault, state});

function storeDevice(tabs: DeviceTab[], activeId: string): void {
  const record: DeviceRecord = {version: 1, tabs, activeId};
  localStorage.setItem(getDeviceRecordStorageKey(TABLE_ID), JSON.stringify(record));
}

const storedRecord = (): unknown => JSON.parse(localStorage.getItem(getDeviceRecordStorageKey(TABLE_ID)) ?? 'null');

/** A remote store that lists `views` and answers each save as the test says. */
function remoteStore(views: SavedView[]) {
  const pending: {resolve: (view: SavedView) => void; reject: (error: Error) => void; view: SavedView}[] = [];
  // `satisfies` keeps each member typed as its mock, so a test can read `store.save` unbound.
  const store = {
    list: vi.fn(async () => views),
    save: vi.fn(
      (_tableId: string, sent: SavedView) =>
        new Promise<SavedView>((resolve, reject) => {
          pending.push({resolve, reject, view: sent});
        }),
    ),
    remove: vi.fn(async () => undefined),
  } satisfies DataTableViewStore;
  return {store, pending};
}

type RemoteStore = ReturnType<typeof remoteStore>['store'];

async function render(store: DataTableViewStore) {
  const utils = renderHook(() =>
    useSavedViews({
      enabled: true,
      tableId: TABLE_ID,
      viewStore: store,
      options: OPTIONS,
      initialUrl: undefined,
      preferences: null,
      apply: vi.fn(),
    }),
  );
  // Let list() resolve.
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
  return utils;
}

const saved = ({save}: RemoteStore) => save.mock.calls.map(([, sent]) => sent);

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('useSavedViews autosave', () => {
  it('writes the device record at once on every change', async () => {
    storeDevice([tab('a', BLANK)], 'a');
    const {store} = remoteStore([view('a', BLANK)]);
    const {result} = await render(store);

    act(() => result.current?.dispatch({type: 'update', id: 'a', state: FAILED}));

    // `unsaved` until the store confirms it, so a page closed before then keeps the edit.
    expect(storedRecord()).toEqual({version: 1, tabs: [tab('a', FAILED)], activeId: 'a', unsaved: ['a']});
    expect(store.save).not.toHaveBeenCalled();
  });

  it('debounces viewStore.save by 800 ms', async () => {
    storeDevice([tab('a', BLANK)], 'a');
    const {store} = remoteStore([view('a', BLANK)]);
    const {result} = await render(store);

    act(() => result.current?.dispatch({type: 'update', id: 'a', state: FAILED}));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });
    act(() => result.current?.dispatch({type: 'update', id: 'a', state: SEARCHED}));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(799);
    });
    expect(store.save).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(saved(store)).toEqual([view('a', SEARCHED)]);
  });

  it('flushes a pending save on tab switch, on close and on unmount', async () => {
    storeDevice([tab('a', BLANK), tab('b', BLANK), tab('c', BLANK)], 'a');
    const {store} = remoteStore([view('a', BLANK), view('b', BLANK), view('c', BLANK)]);
    const {result, unmount} = await render(store);

    act(() => result.current?.dispatch({type: 'update', id: 'a', state: FAILED}));
    act(() => result.current?.dispatch({type: 'activate', id: 'b'}));
    expect(saved(store)).toEqual([view('a', FAILED)]);

    act(() => result.current?.dispatch({type: 'update', id: 'b', state: FAILED}));
    act(() => result.current?.dispatch({type: 'close', id: 'b'}));
    expect(saved(store)).toEqual([view('a', FAILED), view('b', FAILED)]);

    act(() => result.current?.dispatch({type: 'update', id: 'c', state: SEARCHED}));
    unmount();
    expect(saved(store)).toEqual([view('a', FAILED), view('b', FAILED), view('c', SEARCHED)]);
  });

  it('never sends a draft to the store', async () => {
    storeDevice([tab('draft', BLANK, null)], 'draft');
    const {store} = remoteStore([]);
    const {result} = await render(store);

    act(() => result.current?.dispatch({type: 'update', id: 'draft', state: FAILED}));
    act(() => result.current?.dispatch({type: 'reset', id: 'draft'}));
    act(() => result.current?.dispatch({type: 'duplicate', id: 'draft', copyName: 'draft copy'}));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });

    expect(store.save).not.toHaveBeenCalled();
    expect(result.current?.status).toBeNull();
  });

  it('naming a draft saves it', async () => {
    storeDevice([tab('draft', FAILED, null)], 'draft');
    const {store} = remoteStore([]);
    const {result} = await render(store);

    act(() => result.current?.dispatch({type: 'rename', id: 'draft', name: 'Failed jobs'}));

    expect(saved(store)).toEqual([{id: 'draft', name: 'Failed jobs', isDefault: false, state: FAILED}]);
  });

  it('reports saving while a save is in flight, saved after, failed after a rejection', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    storeDevice([tab('a', BLANK)], 'a');
    const {store, pending} = remoteStore([view('a', BLANK)]);
    const {result} = await render(store);
    expect(result.current?.status).toBe('saved');

    act(() => result.current?.dispatch({type: 'update', id: 'a', state: FAILED}));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(800);
    });
    expect(result.current?.status).toBe('saving');

    await act(async () => {
      pending[0]?.resolve(view('a', FAILED));
    });
    expect(result.current?.status).toBe('saved');

    act(() => result.current?.dispatch({type: 'update', id: 'a', state: SEARCHED}));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(800);
    });
    await act(async () => {
      pending[1]?.reject(new Error('offline'));
    });
    expect(result.current?.status).toBe('failed');
  });

  it('retry sends the latest state, not the failed one', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    storeDevice([tab('a', BLANK)], 'a');
    const {store, pending} = remoteStore([view('a', BLANK)]);
    const {result} = await render(store);

    act(() => result.current?.dispatch({type: 'update', id: 'a', state: FAILED}));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(800);
    });
    // The user keeps typing while the save is in flight, then the save fails.
    act(() => result.current?.dispatch({type: 'update', id: 'a', state: SEARCHED}));
    await act(async () => {
      pending[0]?.reject(new Error('offline'));
    });
    act(() => result.current?.retry());

    expect(saved(store).at(-1)).toEqual(view('a', SEARCHED));
  });

  it('set as default saves both views whose flag changed', async () => {
    storeDevice([tab('a', BLANK), tab('b', FAILED)], 'b');
    const {store} = remoteStore([view('a', BLANK, true), view('b', FAILED), view('c', SEARCHED)]);
    const {result} = await render(store);

    act(() => result.current?.setDefault('b', true));

    expect(saved(store)).toEqual([view('b', FAILED, true), view('a', BLANK, false)]);
    expect(result.current?.views.filter(({isDefault}) => isDefault).map(({id}) => id)).toEqual(['b']);
  });

  it('set as default saves the old default from the store when it is not open', async () => {
    storeDevice([tab('b', FAILED)], 'b');
    const {store} = remoteStore([view('a', BLANK, true), view('b', FAILED)]);
    const {result} = await render(store);
    // The load brings the remote default to the front, so close it to leave it only in the store.
    act(() => result.current?.dispatch({type: 'close', id: 'a'}));
    expect(result.current?.record.tabs.map(({id}) => id)).toEqual(['b']);

    act(() => result.current?.setDefault('b', true));

    expect(saved(store)).toEqual([view('b', FAILED, true), view('a', BLANK, false)]);
  });

  it('unsetting the default saves only that view', async () => {
    storeDevice([tab('a', BLANK)], 'a');
    const {store} = remoteStore([view('a', BLANK, true), view('b', FAILED)]);
    const {result} = await render(store);

    act(() => result.current?.setDefault('a', false));

    expect(saved(store)).toEqual([view('a', BLANK, false)]);
  });

  it('adopts the id the store gives a draft it saves for the first time', async () => {
    storeDevice([tab('draft', FAILED, null)], 'draft');
    const {store, pending} = remoteStore([view('b', BLANK)]);
    const {result} = await render(store);

    act(() => result.current?.dispatch({type: 'rename', id: 'draft', name: 'Failed jobs'}));
    await act(async () => {
      pending[0]?.resolve({id: 'server-1', name: 'Failed jobs', isDefault: false, state: FAILED});
    });

    expect(result.current?.record).toEqual({
      version: 1,
      tabs: [tab('server-1', FAILED, 'Failed jobs')],
      activeId: 'server-1',
    });
    expect(result.current?.views.map(({id}) => id)).toEqual(['b', 'server-1']);
    expect(result.current?.status).toBe('saved');
  });

  it('follows back to a draft under the id the store gave it while another tab was in front', async () => {
    storeDevice([tab('a', FAILED), tab('draft', BLANK, null)], 'a');
    const {store, pending} = remoteStore([view('a', FAILED)]);
    const {result} = await render(store);
    act(() => result.current?.dispatch({type: 'activate', id: 'draft'}));
    act(() => result.current?.dispatch({type: 'rename', id: 'draft', name: 'Blank'}));
    act(() => result.current?.dispatch({type: 'activate', id: 'a'}));
    await act(async () => {
      pending[0]?.resolve({id: 'server-1', name: 'Blank', isDefault: false, state: BLANK});
    });
    act(() => result.current?.dispatch({type: 'update', id: 'server-1', state: SEARCHED}));

    act(() => result.current?.follow(BLANK, 0));

    expect(result.current?.record).toEqual({
      version: 1,
      tabs: [tab('a', FAILED), tab('server-1', BLANK, 'Blank')],
      activeId: 'server-1',
    });
  });

  it('sends an edit made during a draft’s first save under the id the store gives it', async () => {
    storeDevice([tab('draft', FAILED, null)], 'draft');
    const {store, pending} = remoteStore([]);
    const {result} = await render(store);

    act(() => result.current?.dispatch({type: 'rename', id: 'draft', name: 'Failed jobs'}));
    act(() => result.current?.dispatch({type: 'update', id: 'draft', state: SEARCHED}));
    await act(async () => {
      pending[0]?.resolve({id: 'server-1', name: 'Failed jobs', isDefault: false, state: FAILED});
    });
    // The edit is still on its way, so the view is not saved yet.
    expect(result.current?.status).toBe('saving');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(800);
    });
    expect(saved(store)).toEqual([
      {id: 'draft', name: 'Failed jobs', isDefault: false, state: FAILED},
      {id: 'server-1', name: 'Failed jobs', isDefault: false, state: SEARCHED},
    ]);
    expect(result.current?.status).toBe('saving');

    await act(async () => {
      pending[1]?.resolve(pending[1].view);
    });
    expect(result.current?.status).toBe('saved');
  });

  it('sends each view whose save is waiting once its own delay ends', async () => {
    storeDevice([tab('a', BLANK), tab('b', FAILED)], 'a');
    const {store} = remoteStore([view('a', BLANK), view('b', FAILED)]);
    const {result} = await render(store);

    // An edit in front, then a reset of the tab behind it from its menu.
    act(() => result.current?.dispatch({type: 'update', id: 'a', state: SEARCHED}));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400);
    });
    act(() => result.current?.dispatch({type: 'reset', id: 'b'}));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400);
    });
    expect(saved(store)).toEqual([view('a', SEARCHED)]);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(400);
    });
    expect(saved(store).map(({id}) => id)).toEqual(['a', 'b']);
  });

  it('keeps a changed view changed under the id the store gives it', async () => {
    storeDevice([tab('a', BLANK)], 'a');
    const {store, pending} = remoteStore([view('a', BLANK)]);
    const {result} = await render(store);

    act(() => result.current?.dispatch({type: 'update', id: 'a', state: FAILED}));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(800);
    });
    await act(async () => {
      pending[0]?.resolve(view('server-a', FAILED));
    });

    expect(result.current?.record.activeId).toBe('server-a');
    expect(result.current?.status).toBe('saved');
  });

  it('reports saving until the last of two saves in flight answers', async () => {
    storeDevice([tab('a', BLANK)], 'a');
    const {store, pending} = remoteStore([view('a', BLANK)]);
    const {result} = await render(store);

    act(() => result.current?.dispatch({type: 'update', id: 'a', state: FAILED}));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(800);
    });
    act(() => result.current?.dispatch({type: 'update', id: 'a', state: SEARCHED}));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(800);
    });
    await act(async () => {
      pending[0]?.resolve(view('a', FAILED));
    });
    expect(result.current?.status).toBe('saving');

    await act(async () => {
      pending[1]?.resolve(view('a', SEARCHED));
    });
    expect(result.current?.status).toBe('saved');
  });

  it('does not warn about a failed save in production', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    storeDevice([tab('a', BLANK)], 'a');
    const {store, pending} = remoteStore([view('a', BLANK)]);
    const {result} = await render(store);

    act(() => result.current?.dispatch({type: 'rename', id: 'a', name: 'Renamed'}));
    await act(async () => {
      pending[0]?.reject(new Error('offline'));
    });

    expect(result.current?.status).toBe('failed');
    expect(warn).not.toHaveBeenCalled();
  });
});
