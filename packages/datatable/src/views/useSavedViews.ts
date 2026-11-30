import {useCallback, useEffect, useRef, useState} from 'react';

import {isDevelopment} from '../isDevelopment';
import {dropStaleColumns} from '../storage/preferences';
import {getViewsStorageKey} from '../storage/storageKey';
import type {
  DataTableViewStore,
  PersistedTableState,
  RowData,
  SavedView,
  SavedViewState,
  ServerTableState,
} from '../types';
import {resolveInitialState, type StateLayer} from '../url/resolveInitialState';
import type {InitialUrl} from '../url/useUrlState';
import type {TableSnapshot} from '../useDataTableState';
import {useTableStatePersistence} from '../useTableStatePersistence';
import {
  readDeviceRecord,
  readUnsaved,
  reduceDeviceRecord,
  type DeviceAction,
  type DeviceContext,
  type DeviceRecord,
  type DeviceTab,
} from './deviceRecord';
import {createLocalViewStore, readLocalViews} from './localViewStore';
import {fromViewState, viewKey, type ViewOptions} from './viewState';

export interface UseSavedViewsOptions<TData extends RowData> {
  /** The `views` prop. */
  readonly enabled: boolean;
  readonly tableId: string | undefined;
  /** The `viewStore` prop. Without one, views are read from and kept in localStorage. */
  readonly viewStore: DataTableViewStore | undefined;
  readonly options: ViewOptions<TData>;
  /** What the table read from the URL on mount. */
  readonly initialUrl: InitialUrl | undefined;
  /** The #1 entry, already read. Seeds the first tab on a device that never had views. */
  readonly preferences: PersistedTableState | null;
  /**
   * Puts a tab's state into the live table. Called when another tab comes to the front, when the
   * tab in front is reset, and when the store replaces the tab in front.
   */
  readonly apply: (snapshot: Required<TableSnapshot>) => void;
}

/** Where the tab in front stands with the store. A pending change counts as saving. */
export type ViewSaveStatus = 'saved' | 'saving' | 'failed';

export interface SavedViews {
  readonly record: DeviceRecord;
  /** The stored views, as the store last listed them, plus what this device has sent since. */
  readonly views: readonly SavedView[];
  /** The state the table starts from: the tab in front, at the URL's page when the URL chose it. */
  readonly initial: Required<TableSnapshot>;
  /** The indicator for the tab in front. `null` on a draft, which is never sent. */
  readonly status: ViewSaveStatus | null;
  /** Changes the device record at once; an edit to a stored view reaches the store 800 ms later. */
  readonly dispatch: (action: DeviceAction) => void;
  /**
   * Back, forward or a link moved the table to `state`. The tab in front takes it only when it
   * already holds that query; otherwise the open tab that does comes to the front, or a draft holds it.
   */
  readonly follow: (state: SavedViewState, pageIndex: number) => void;
  /** Sends the tab in front again, with its latest state. */
  readonly retry: () => void;
  /** Makes a view the default, or unsets it. The view that loses the flag is saved too. */
  readonly setDefault: (id: string, isDefault: boolean) => void;
  /** Deletes a view from the store. Rejects when the store does; the tab is left to the caller. */
  readonly remove: (id: string) => Promise<void>;
}

/** "+": the column defaults, with no filter and no search. */
export function blankViewState<TData extends RowData>(options: ViewOptions<TData>): SavedViewState {
  return {
    version: 1,
    sorting: options.defaults.sorting,
    columnFilters: [],
    globalFilter: '',
    pageSize: options.defaults.pageSize,
  };
}

/** The #1 entry as a view, so turning views on keeps the layout a user already arranged. */
function preferencesViewState<TData extends RowData>(
  preferences: PersistedTableState | null,
  options: ViewOptions<TData>,
): SavedViewState {
  const blank = blankViewState(options);
  if (!preferences) return blank;
  const clean = dropStaleColumns(
    preferences,
    options.columns.map(({id}) => id),
  );
  const {columnOrder, columnPinning, columnSizing, columnVisibility} = clean;
  return {
    ...blank,
    sorting: clean.sorting ?? blank.sorting,
    columnFilters: clean.columnFilters ?? blank.columnFilters,
    globalFilter: clean.globalFilter ?? blank.globalFilter,
    pageSize: clean.pageSize ?? blank.pageSize,
    ...(columnOrder && columnOrder.length > 0 && {columnOrder}),
    ...(columnPinning && {columnPinning}),
    ...(columnSizing && Object.keys(columnSizing).length > 0 && {columnSizing}),
    ...(columnVisibility && Object.keys(columnVisibility).length > 0 && {columnVisibility}),
  };
}

function layerOf(state: SavedViewState): StateLayer {
  return {
    sorting: state.sorting,
    columnFilters: state.columnFilters,
    globalFilter: state.globalFilter,
    pageSize: state.pageSize,
    pageIndex: 0,
  };
}

function serverStateOf(state: SavedViewState): ServerTableState {
  return {
    pagination: {pageIndex: 0, pageSize: state.pageSize},
    sorting: state.sorting,
    columnFilters: state.columnFilters,
    globalFilter: state.globalFilter,
  };
}

function readStoredRecord(tableId: string): {
  readonly record: DeviceRecord | null;
  readonly unsaved: readonly string[];
} {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(getViewsStorageKey(tableId)) ?? 'null');
    return {record: readDeviceRecord(value), unsaved: readUnsaved(value)};
  } catch {
    return {record: null, unsaved: []};
  }
}

/** Writes the record, with the stored tabs whose changes the store has not confirmed yet. */
function writeStoredRecord(tableId: string, record: DeviceRecord, dirty: ReadonlySet<string>): void {
  const unsaved = record.tabs.filter(({id, stored}) => stored && dirty.has(id)).map(({id}) => id);
  try {
    localStorage.setItem(
      getViewsStorageKey(tableId),
      JSON.stringify(unsaved.length > 0 ? {...record, unsaved} : record),
    );
  } catch {
    // Full or blocked storage: the tabs still work for this visit.
  }
}

/** The local store's default view, read synchronously. None when storage is unavailable. */
function readLocalDefault(tableId: string): SavedView | undefined {
  try {
    return readLocalViews(localStorage, tableId).find(({isDefault}) => isDefault);
  } catch {
    return undefined;
  }
}

/** A random id. `randomUUID` exists only in a secure context, so plain http gets 16 random bytes as hex. */
function createId(): string {
  const random: Partial<Pick<Crypto, 'randomUUID'>> = crypto;
  if (random.randomUUID) return random.randomUUID();
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

const activeOf = (record: DeviceRecord): DeviceTab | undefined => record.tabs.find(({id}) => id === record.activeId);

interface Resolved {
  readonly record: DeviceRecord;
  readonly initial: Required<TableSnapshot>;
  /** No device record yet: the one tab is provisional, so a remote default may replace it. */
  readonly fresh: boolean;
  /** The URL or a local default chose the tab, so a later `list()` must not move the user. */
  readonly decided: boolean;
  /** Stored tabs the last visit changed and the store never confirmed: still to send. */
  readonly unsaved: readonly string[];
}

/**
 * Which tab the table opens on: the open tab matching the URL (or a new draft holding it), then
 * the default view, then the last active tab, then a first draft seeded from the #1 entry.
 */
function resolveOnMount<TData extends RowData>(
  input: Pick<UseSavedViewsOptions<TData>, 'tableId' | 'viewStore' | 'options' | 'initialUrl' | 'preferences'> & {
    readonly tableId: string;
  },
  context: DeviceContext,
): Resolved {
  const {tableId, viewStore, options, initialUrl, preferences} = input;
  const {record: cached, unsaved} = readStoredRecord(tableId);
  const seed: DeviceTab = {
    id: createId(),
    name: null,
    stored: false,
    state: preferencesViewState(preferences, options),
  };
  let record: DeviceRecord = cached ?? {version: 1, tabs: [seed], activeId: seed.id};
  const current = cached?.tabs.find(({id}) => id === cached.activeId) ?? seed;
  // `front` is the state of the tab the record now has in front.
  const finish = (next: DeviceRecord, front: SavedViewState, decided: boolean, pageIndex = 0): Resolved => {
    const initial = fromViewState(front, options);
    return {
      record: next,
      initial: {...initial, pagination: {...initial.pagination, pageIndex}},
      fresh: !cached,
      decided,
      unsaved,
    };
  };

  if (initialUrl?.search) {
    const fromUrl = resolveInitialState({
      url: initialUrl.search,
      view: layerOf(current.state),
      defaults: serverStateOf(blankViewState(options)),
      ownedFilterIds: initialUrl.ownedFilterIds,
    });
    const key = viewKey(fromUrl, options);
    const match = record.tabs.find(({state}) => viewKey(serverStateOf(state), options) === key);
    if (match) {
      record = reduceDeviceRecord(record, {type: 'activate', id: match.id}, context);
      return finish(record, match.state, true, fromUrl.pagination.pageIndex);
    }
    const state: SavedViewState = {
      ...current.state,
      sorting: fromUrl.sorting,
      columnFilters: fromUrl.columnFilters,
      globalFilter: fromUrl.globalFilter,
      pageSize: fromUrl.pagination.pageSize,
    };
    // On a new device the seed tab takes the URL rather than sitting beside it.
    record = cached
      ? reduceDeviceRecord(record, {type: 'open', tab: {id: createId(), name: null, stored: false, state}}, context)
      : reduceDeviceRecord(record, {type: 'update', id: seed.id, state}, context);
    return finish(record, state, true, fromUrl.pagination.pageIndex);
  }

  // Only the local store can be read before the first render; a remote default arrives with `list()`.
  const localDefault = viewStore ? undefined : readLocalDefault(tableId);
  if (localDefault) {
    // A tab already open on the default keeps its own state, which may hold unsaved changes.
    const tab: DeviceTab = cached?.tabs.find(({id}) => id === localDefault.id) ?? {
      id: localDefault.id,
      name: localDefault.name,
      stored: true,
      state: localDefault.state,
    };
    // On a new device the default replaces the seed tab rather than sitting beside it.
    record = cached
      ? reduceDeviceRecord(cached, {type: 'open', tab}, context)
      : {...record, tabs: [tab], activeId: tab.id};
    return finish(record, tab.state, true);
  }
  return finish(record, current.state, false);
}

/** One stored tab against the store's copy: gone becomes a draft, changed takes the server's. */
function refreshTab(
  record: DeviceRecord,
  tab: DeviceTab,
  server: SavedView | undefined,
  context: DeviceContext,
): DeviceRecord {
  if (!server) return reduceDeviceRecord(record, {type: 'markDeleted', id: tab.id}, context);
  let next = record;
  if (server.name !== tab.name) {
    next = reduceDeviceRecord(next, {type: 'rename', id: tab.id, name: server.name}, context);
  }
  if (JSON.stringify(server.state) !== JSON.stringify(tab.state)) {
    next = reduceDeviceRecord(next, {type: 'update', id: tab.id, state: server.state}, context);
  }
  return next;
}

interface ReconcileInput {
  readonly resolved: Resolved;
  /** Tabs changed on this device and not yet saved: their copy wins. */
  readonly dirty: ReadonlySet<string>;
  /** The user did something since mount, so the table must not switch under them. */
  readonly touched: boolean;
  readonly context: DeviceContext;
}

/**
 * The device record once the store has answered. A view gone from the store stays open as a
 * draft; one changed elsewhere replaces the cached copy unless this device changed it too. On a
 * load nothing else decided, a remote default view comes to the front. `apply` is the state the
 * table must take, when the tab in front changed.
 */
function reconcile(
  current: DeviceRecord,
  listed: readonly SavedView[],
  {resolved, dirty, touched, context}: ReconcileInput,
): {readonly record: DeviceRecord; readonly apply: SavedViewState | null} {
  const byId = new Map(listed.map((view) => [view.id, view]));
  let record = current;
  for (const tab of current.tabs) {
    if (tab.stored && !dirty.has(tab.id)) record = refreshTab(record, tab, byId.get(tab.id), context);
  }
  const active = activeOf(record);
  const before = activeOf(current);
  const apply = active && before && active.state !== before.state ? active.state : null;

  const remoteDefault = listed.find(({isDefault}) => isDefault);
  if (resolved.decided || touched || !remoteDefault || remoteDefault.id === record.activeId) return {record, apply};
  const open = record.tabs.find(({id}) => id === remoteDefault.id);
  const tab: DeviceTab = open ?? {
    id: remoteDefault.id,
    name: remoteDefault.name,
    stored: true,
    state: remoteDefault.state,
  };
  record = reduceDeviceRecord(record, {type: 'open', tab}, context);
  // On a new device the provisional first tab gives way to the default.
  const provisional = resolved.fresh && !open ? resolved.record.activeId : null;
  if (provisional) record = {...record, tabs: record.tabs.filter(({id}) => id !== provisional)};
  return {record, apply: tab.state};
}

/**
 * The #1 entry, read once on mount to seed a first tab, with the initial filters and search where
 * it has none, as the table starts without views. Not read at all when views are off.
 */
export function useViewPreferences(
  enabled: boolean,
  tableId: string | undefined,
  initial: Pick<PersistedTableState, 'columnFilters' | 'globalFilter'>,
): PersistedTableState | null {
  const {loadPersistedState} = useTableStatePersistence(enabled ? tableId : undefined);
  const [preferences] = useState(loadPersistedState);
  if (!preferences && !initial.columnFilters && !initial.globalFilter) return null;
  return {
    ...preferences,
    columnFilters: preferences?.columnFilters ?? initial.columnFilters,
    globalFilter: preferences?.globalFilter ?? initial.globalFilter,
  };
}

/** How long the table waits after the last change before it sends a view to the store. */
const SAVE_DELAY_MS = 800;

/** How many URL entries the page remembers the writing tab of. Older ones fall back to a match. */
const WRITTEN_LIMIT = 50;

/** The record while views are off. Nothing reads it: the hook returns `null` instead. */
const NO_TABS: DeviceRecord = {version: 1, tabs: [], activeId: ''};

/**
 * The tabs open on this device, which one is in front, and the stored views. Resolves the tab
 * synchronously on mount, so the first render and the first query are already right, then
 * reconciles with the store when `list()` resolves. `null` when views are off.
 */
export function useSavedViews<TData extends RowData>(input: UseSavedViewsOptions<TData>): SavedViews | null {
  const {enabled, tableId, viewStore, options, apply} = input;
  const active = enabled && tableId !== undefined;
  const [context] = useState<DeviceContext>(() => ({defaults: blankViewState(options), createId}));
  const [mounted] = useState<Resolved | null>(() => (active ? resolveOnMount({...input, tableId}, context) : null));
  const [record, setRecord] = useState<DeviceRecord>(mounted?.record ?? NO_TABS);
  const [views, setViews] = useState<readonly SavedView[]>([]);
  const [pending, setPending] = useState<ReadonlyMap<string, 'saving' | 'failed'>>(() => new Map());
  const recordRef = useRef(record);
  const viewsRef = useRef<readonly SavedView[]>([]);
  // Tabs changed on this device and not yet saved. Their local copy wins over the server's.
  const dirty = useRef(new Set<string>(mounted?.unsaved));
  const touched = useRef(false);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  // One entry per save sent and not answered yet, so a view can have several in flight.
  const inFlight = useRef<string[]>([]);
  const [local] = useState(createLocalViewStore);
  // The store is read when it is called, not depended on: a parent that writes `viewStore` inline
  // hands a new object every render, which must not list again or flush a save early.
  // Which tab was in front when each query was in the URL, latest last: back and forward return
  // to that tab. Per page, so history from before a reload falls back to a matching tab.
  const written = useRef(new Map<string, string>());
  const latest = useRef({options, apply, store: viewStore ?? local});
  useEffect(() => {
    latest.current = {options, apply, store: viewStore ?? local};
  });

  useEffect(() => {
    if (enabled && tableId === undefined && isDevelopment()) {
      console.warn('[DataTable] `views` needs a `tableId` to keep the views under, so no tabs are shown.');
    }
  }, [enabled, tableId]);

  // The callbacks below only run once `mounted` is set, which takes a `tableId`.
  const key = tableId ?? '';

  const remember = useCallback((next: DeviceRecord) => {
    // The reducer always keeps the front tab in the record, so this sets exactly one query.
    for (const front of next.tabs) {
      if (front.id !== next.activeId) continue;
      const query = viewKey(serverStateOf(front.state), latest.current.options);
      written.current.delete(query);
      written.current.set(query, front.id);
    }
    for (const stale of [...written.current.keys()].slice(0, -WRITTEN_LIMIT)) written.current.delete(stale);
  }, []);

  const commit = useCallback(
    (next: DeviceRecord) => {
      if (next === recordRef.current) return;
      recordRef.current = next;
      setRecord(next);
      writeStoredRecord(key, next, dirty.current);
      remember(next);
    },
    [key, remember],
  );

  const changeViews = useCallback((change: (current: readonly SavedView[]) => readonly SavedView[]) => {
    viewsRef.current = change(viewsRef.current);
    setViews(viewsRef.current);
  }, []);

  const markStatus = useCallback((id: string, status: 'saving' | 'failed' | null) => {
    setPending((current) => {
      if ((current.get(id) ?? null) === status) return current;
      const next = new Map(current);
      if (status) next.set(id, status);
      else next.delete(id);
      return next;
    });
  }, []);

  /** The store answered: adopt the id it gave, and call the view saved unless more is on the way. */
  const settled = useCallback(
    (id: string, stored: SavedView) => {
      if (stored.id !== id) {
        changeViews((current) => current.map((view) => (view.id === id ? stored : view)));
        if (dirty.current.delete(id)) dirty.current.add(stored.id);
        for (const [query, owner] of written.current) if (owner === id) written.current.set(query, stored.id);
        commit(reduceDeviceRecord(recordRef.current, {type: 'adoptId', id, storedId: stored.id}, context));
        markStatus(id, null);
        // An edit made while this save was in flight still goes out, under the new id.
        const timer = timers.current.get(id);
        if (timer !== undefined) {
          timers.current.delete(id);
          timers.current.set(stored.id, timer);
          markStatus(stored.id, 'saving');
        }
      }
      if (!inFlight.current.includes(id) && !timers.current.has(stored.id)) {
        dirty.current.delete(stored.id);
        writeStoredRecord(key, recordRef.current, dirty.current);
        markStatus(stored.id, null);
      }
    },
    [key, changeViews, commit, context, markStatus],
  );

  /** Sends one view to the store now. A draft, or a view nobody can name, is never sent. */
  const send = useCallback(
    (id: string, isDefault?: boolean) => {
      clearTimeout(timers.current.get(id));
      timers.current.delete(id);
      const known = viewsRef.current.find((view) => view.id === id);
      const tab = recordRef.current.tabs.find((open) => open.id === id);
      // An open tab speaks for itself; a draft has no name to send. Every other id is a stored view.
      const open = tab?.stored && tab.name ? {name: tab.name, state: tab.state} : null;
      const named = tab ? open : known;
      if (!named) return;
      const {name, state} = named;
      const view: SavedView = {id, name, isDefault: isDefault ?? known?.isDefault ?? false, state};
      changeViews((current) =>
        known ? current.map((stored) => (stored.id === id ? view : stored)) : [...current, view],
      );
      inFlight.current.push(id);
      markStatus(id, 'saving');
      const save = async () => {
        let stored: SavedView | null = null;
        try {
          stored = await latest.current.store.save(key, view);
        } catch (error) {
          if (isDevelopment()) console.warn(`[DataTable] Could not save the view "${name}":`, error);
        }
        inFlight.current.splice(inFlight.current.indexOf(id), 1);
        if (stored) settled(id, stored);
        else markStatus(id, 'failed');
      };
      void save();
    },
    [key, changeViews, markStatus, settled],
  );

  /** Sends the view 800 ms after the last change to it. */
  const schedule = useCallback(
    (id: string) => {
      if (!recordRef.current.tabs.some((tab) => tab.id === id && tab.stored)) return;
      clearTimeout(timers.current.get(id));
      markStatus(id, 'saving');
      const timer = setTimeout(() => {
        // Found by its timer, not its id: a draft's first save can change the id while this waits.
        for (const [due, waiting] of timers.current) if (waiting === timer) send(due);
      }, SAVE_DELAY_MS);
      timers.current.set(id, timer);
    },
    [markStatus, send],
  );

  const flush = useCallback(() => {
    // `send` deletes the entry it sends; a Map iterator tolerates that.
    for (const id of timers.current.keys()) send(id);
  }, [send]);

  // The record as resolved on mount may differ from storage (a new tab, another active one).
  useEffect(() => {
    if (!mounted) return;
    writeStoredRecord(key, mounted.record, dirty.current);
    remember(mounted.record);
  }, [key, mounted, remember]);

  // A change the debounce has not sent yet still reaches the store when the table goes away. A
  // closed or navigated page may never unmount, so it goes on `pagehide` too.
  useEffect(() => {
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [flush]);

  const dispatch = useCallback(
    (action: DeviceAction) => {
      const current = recordRef.current;
      touched.current = true;
      // A switch or a close leaves the tab behind, so its pending save goes now.
      if (action.type === 'activate' || action.type === 'close') flush();
      if (action.type === 'update') dirty.current.add(action.id);
      const next = reduceDeviceRecord(current, action, context);
      commit(next);
      // Another state in front (a switch, a close, a reset): the table takes it. An update came
      // from the table, so it already shows it; a duplicate shares the state it copied.
      const front = activeOf(next);
      if (action.type !== 'update' && front && front.state !== activeOf(current)?.state) {
        latest.current.apply(fromViewState(front.state, latest.current.options));
      }
      if (action.type === 'update' || action.type === 'reset') schedule(action.id);
      // Naming a draft saves it; a duplicate is saved at once, as the copy now in front.
      if (action.type === 'rename') send(action.id);
      if (action.type === 'duplicate' && next.activeId !== current.activeId) send(next.activeId, false);
    },
    [commit, context, flush, schedule, send],
  );

  const follow = useCallback(
    (state: SavedViewState, pageIndex: number) => {
      const viewOptions = latest.current.options;
      const query = viewKey(serverStateOf(state), viewOptions);
      const holds = (tab: DeviceTab) => viewKey(serverStateOf(tab.state), viewOptions) === query;
      const current = recordRef.current;
      // The tab that wrote this entry, then an open tab holding the query, then a draft.
      const owner = current.tabs.find((tab) => tab.id === written.current.get(query));
      const match =
        owner ?? current.tabs.find((tab) => tab.id === current.activeId && holds(tab)) ?? current.tabs.find(holds);
      // The tab in front wrote the entry or holds the query: an undo, or only the layout moved under it.
      if (match?.id === current.activeId) {
        dispatch({type: 'update', id: match.id, state});
        return;
      }
      touched.current = true;
      flush();
      const tab = match ?? {id: createId(), name: null, stored: false, state};
      let next = reduceDeviceRecord(current, {type: 'open', tab}, context);
      // A tab that has moved on since it wrote the entry steps back to it, keeping its own layout.
      const undone: SavedViewState | null =
        match && !holds(match)
          ? {
              ...match.state,
              sorting: state.sorting,
              columnFilters: state.columnFilters,
              globalFilter: state.globalFilter,
              pageSize: state.pageSize,
            }
          : null;
      if (match && undone) {
        next = reduceDeviceRecord(next, {type: 'update', id: match.id, state: undone}, context);
        dirty.current.add(match.id);
      }
      commit(next);
      if (match && undone) schedule(match.id);
      // The table already shows the URL's query. A matching tab brings its own layout, at the URL's page.
      if (match) {
        const snapshot = fromViewState(undone ?? match.state, viewOptions);
        latest.current.apply({...snapshot, pagination: {...snapshot.pagination, pageIndex}});
      }
    },
    [commit, context, dispatch, flush, schedule],
  );

  const retry = useCallback(() => send(recordRef.current.activeId), [send]);

  /** Makes one view the default, or unsets it. The view that loses the flag is saved too. */
  const setDefault = useCallback(
    (id: string, isDefault: boolean) => {
      touched.current = true;
      const previous = isDefault ? viewsRef.current.find((view) => view.isDefault && view.id !== id) : undefined;
      send(id, isDefault);
      if (previous) send(previous.id, false);
    },
    [send],
  );

  const remove = useCallback(
    async (id: string) => {
      clearTimeout(timers.current.get(id));
      timers.current.delete(id);
      await latest.current.store.remove(key, id);
      dirty.current.delete(id);
      writeStoredRecord(key, recordRef.current, dirty.current);
      markStatus(id, null);
      changeViews((current) => current.filter((view) => view.id !== id));
    },
    [key, markStatus, changeViews],
  );

  useEffect(() => {
    if (!mounted) return undefined;
    let cancelled = false;
    const load = async () => {
      let listed: SavedView[];
      try {
        listed = await latest.current.store.list(key);
      } catch (error) {
        if (!cancelled && isDevelopment()) {
          console.warn(`[DataTable] Could not list the saved views for "${key}":`, error);
        }
        return;
      }
      if (cancelled) return;
      // An unsent edit to a view deleted elsewhere is not sent, or an upsert would recreate it. It
      // stays on the tab, which reconcile turns into a draft like any other view gone from the store.
      for (const id of mounted.unsaved) if (!listed.some((view) => view.id === id)) dirty.current.delete(id);
      changeViews(() => listed);
      const {record: next, apply: state} = reconcile(recordRef.current, listed, {
        resolved: mounted,
        dirty: dirty.current,
        touched: touched.current,
        context,
      });
      commit(next);
      if (state) latest.current.apply(fromViewState(state, latest.current.options));
      // What the last visit changed and the store never confirmed goes out again.
      for (const id of mounted.unsaved.filter((unsent) => dirty.current.has(unsent))) send(id);
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [mounted, key, commit, changeViews, context, send]);

  if (!mounted) return null;
  const front = activeOf(record);
  const status = front?.stored ? (pending.get(front.id) ?? 'saved') : null;
  return {record, views, initial: mounted.initial, status, dispatch, follow, retry, setDefault, remove};
}
