import {isRecord} from '../isRecord';
import {getSavedViewsStorageKey} from '../storage/storageKey';
import type {DataTableViewStore, SavedView} from '../types';
import {readViewState} from './viewState';

function readView(value: unknown): SavedView | null {
  if (!isRecord(value)) return null;
  const {id, name, isDefault} = value;
  if (typeof id !== 'string' || typeof name !== 'string' || typeof isDefault !== 'boolean') return null;
  const state = readViewState(value.state);
  return state && {id, name, isDefault, state};
}

/** The stored views, skipping any this build cannot read. A missing or broken entry is no views. */
export function readLocalViews(storage: Storage, tableId: string): SavedView[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(storage.getItem(getSavedViewsStorageKey(tableId)) ?? 'null');
  } catch {
    return [];
  }
  if (!isRecord(parsed) || !Array.isArray(parsed.views)) return [];
  return parsed.views.flatMap((item: unknown) => readView(item) ?? []);
}

function writeViews(storage: Storage, tableId: string, views: readonly SavedView[]): void {
  storage.setItem(getSavedViewsStorageKey(tableId), JSON.stringify({version: 1, views}));
}

/**
 * The store used when the table is given no `viewStore`: views kept in this browser's
 * localStorage. Every method resolves or rejects; a full or blocked storage rejects the
 * promise rather than throwing at the call site. Not exported.
 */
export function createLocalViewStore(storage?: Storage): DataTableViewStore {
  // Read lazily, so creating the store during a server render does not touch `localStorage`.
  const target = () => storage ?? localStorage;
  return {
    list: async (tableId) => readLocalViews(target(), tableId),
    save: async (tableId, view) => {
      const views = readLocalViews(target(), tableId).map((stored) =>
        view.isDefault && stored.isDefault ? {...stored, isDefault: false} : stored,
      );
      const known = views.some(({id}) => id === view.id);
      writeViews(
        target(),
        tableId,
        known ? views.map((stored) => (stored.id === view.id ? view : stored)) : [...views, view],
      );
      return view;
    },
    remove: async (tableId, viewId) => {
      writeViews(
        target(),
        tableId,
        readLocalViews(target(), tableId).filter(({id}) => id !== viewId),
      );
    },
  };
}
