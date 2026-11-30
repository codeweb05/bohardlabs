import {afterEach, describe, expect, it} from 'vitest';

import {getSavedViewsStorageKey} from '../storage/storageKey';
import type {SavedView, SavedViewState} from '../types';
import {createLocalViewStore} from './localViewStore';

const STATE: SavedViewState = {version: 1, sorting: [], columnFilters: [], globalFilter: '', pageSize: 25};

const view = (id: string, isDefault = false): SavedView => ({id, name: `View ${id}`, isDefault, state: STATE});

afterEach(() => {
  localStorage.clear();
});

describe('createLocalViewStore', () => {
  it('lists nothing for a new table', async () => {
    await expect(createLocalViewStore().list('orders')).resolves.toEqual([]);
  });

  it('saves, lists and removes a view', async () => {
    const store = createLocalViewStore();
    await store.save('orders', view('a'));
    await store.save('orders', view('b'));
    await store.save('orders', {...view('a'), name: 'Renamed'});
    expect(await store.list('orders')).toEqual([{...view('a'), name: 'Renamed'}, view('b')]);
    // Kept under the table's own key, so two tables never see each other's views.
    expect(await store.list('invoices')).toEqual([]);
    expect(localStorage.getItem(getSavedViewsStorageKey('orders'))).not.toBeNull();

    await store.remove('orders', 'a');
    expect(await store.list('orders')).toEqual([view('b')]);
  });

  it('keeps at most one default', async () => {
    const store = createLocalViewStore();
    await store.save('orders', view('a', true));
    await store.save('orders', view('b', true));
    expect((await store.list('orders')).map(({id, isDefault}) => [id, isDefault])).toEqual([
      ['a', false],
      ['b', true],
    ]);
  });

  it('returns the same id it was given', async () => {
    await expect(createLocalViewStore().save('orders', view('a'))).resolves.toEqual(view('a'));
  });

  it('survives a storage that throws on write by rejecting, not throwing synchronously', async () => {
    const full: Storage = {
      length: 0,
      clear: () => undefined,
      key: () => null,
      getItem: () => null,
      removeItem: () => {
        throw new DOMException('Quota exceeded', 'QuotaExceededError');
      },
      setItem: () => {
        throw new DOMException('Quota exceeded', 'QuotaExceededError');
      },
    };
    const store = createLocalViewStore(full);
    let pending: Promise<unknown> | undefined;
    expect(() => {
      pending = store.save('orders', view('a'));
    }).not.toThrow();
    await expect(pending).rejects.toThrow('Quota exceeded');
    await expect(store.remove('orders', 'a')).rejects.toThrow('Quota exceeded');
  });

  it('ignores an entry that is not valid JSON', async () => {
    localStorage.setItem(getSavedViewsStorageKey('orders'), '{not json');
    await expect(createLocalViewStore().list('orders')).resolves.toEqual([]);
  });

  it('skips a stored view it cannot read and keeps the rest', async () => {
    localStorage.setItem(
      getSavedViewsStorageKey('orders'),
      JSON.stringify({version: 1, views: [view('a'), 'b', {id: 'b', name: 3}, {...view('c'), state: {version: 9}}]}),
    );
    await expect(createLocalViewStore().list('orders')).resolves.toEqual([view('a')]);
  });
});
