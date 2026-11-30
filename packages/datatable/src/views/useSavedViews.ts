import {useCallback, useEffect, useMemo, useRef, useState} from 'react';

import {isDevelopment} from '../isDevelopment';
import {dropStaleColumns} from '../storage/preferences';
import {getDeviceRecordStorageKey} from '../storage/storageKey';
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

function readStoredRecord(tableId: string): DeviceRecord | null {
  try {
    return readDeviceRecord(JSON.parse(localStorage.getItem(getDeviceRecordStorageKey(tableId)) ?? 'null'));
  } catch {
    return null;
  }
}

function writeStoredRecord(tableId: string, record: DeviceRecord): void {
  try {
    localStorage.setItem(getDeviceRecordStorageKey(tableId), JSON.stringify(record));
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

const createId = () => crypto.randomUUID();

const activeOf = (record: DeviceRecord): DeviceTab | undefined => record.tabs.find(({id}) => id === record.activeId);

interface Resolved {
  readonly record: DeviceRecord;
  readonly initial: Required<TableSnapshot>;
  /** No device record yet: the one tab is provisional, so a remote default may replace it. */
  readonly fresh: boolean;
  /** The URL or a local default chose the tab, so a later `list()` must not move the user. */
  readonly decided: boolean;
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
  const cached = readStoredRecord(tableId);
  const seed: DeviceTab = {
    id: createId(),
    name: null,
    stored: false,
    state: preferencesViewState(preferences, options),
  };
  let record: DeviceRecord = cached ?? {version: 1, tabs: [seed], activeId: seed.id};
  const current = activeOf(record) ?? seed;
  const finish = (next: DeviceRecord, decided: boolean, pageIndex = 0): Resolved => {
    const active = activeOf(next) ?? seed;
    const initial = fromViewState(active.state, options);
    return {
      record: next,
      initial: {...initial, pagination: {...initial.pagination, pageIndex}},
      fresh: !cached,
      decided,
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
    } else {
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
    }
    return finish(record, true, fromUrl.pagination.pageIndex);
  }

  // Only the local store can be read before the first render; a remote default arrives with `list()`.
  const localDefault = viewStore ? undefined : readLocalDefault(tableId);
  if (localDefault) {
    const open = record.tabs.some(({id}) => id === localDefault.id);
    const tab: DeviceTab = {id: localDefault.id, name: localDefault.name, stored: true, state: localDefault.state};
    record = reduceDeviceRecord(record, {type: 'open', tab}, context);
    if (!cached && !open) record = {...record, tabs: record.tabs.filter(({id}) => id !== seed.id)};
    return finish(record, true);
  }
  return finish(record, false);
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

/** The #1 entry, read once on mount to seed a first tab. Not read at all when views are off. */
export function useViewPreferences(enabled: boolean, tableId: string | undefined): PersistedTableState | null {
  const {loadPersistedState} = useTableStatePersistence(enabled ? tableId : undefined);
  const [preferences] = useState(loadPersistedState);
  return preferences;
}

/** How long the table waits after the last change before it sends a view to the store. */
const SAVE_DELAY_MS = 800;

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
  const [record, setRecord] = useState<DeviceRecord | null>(mounted?.record ?? null);
  const [views, setViews] = useState<readonly SavedView[]>([]);
  const [pending, setPending] = useState<ReadonlyMap<string, 'saving' | 'failed'>>(() => new Map());
  const recordRef = useRef(record);
  const viewsRef = useRef<readonly SavedView[]>([]);
  // Tabs changed on this device and not yet saved. Their local copy wins over the server's.
  const dirty = useRef(new Set<string>());
  const touched = useRef(false);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const inFlight = useRef(new Map<string, number>());
  const latest = useRef({options, apply});
  useEffect(() => {
    latest.current = {options, apply};
  });
  const store = useMemo(() => viewStore ?? createLocalViewStore(), [viewStore]);

  useEffect(() => {
    if (enabled && tableId === undefined && isDevelopment()) {
      console.warn('[DataTable] `views` needs a `tableId` to keep the views under, so no tabs are shown.');
    }
  }, [enabled, tableId]);

  const commit = useCallback(
    (next: DeviceRecord) => {
      if (next === recordRef.current || tableId === undefined) return;
      recordRef.current = next;
      setRecord(next);
      writeStoredRecord(tableId, next);
    },
    [tableId],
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
        const current = recordRef.current;
        if (current) commit(reduceDeviceRecord(current, {type: 'adoptId', id, storedId: stored.id}, context));
        if (dirty.current.delete(id)) dirty.current.add(stored.id);
        markStatus(id, null);
      }
      if (!inFlight.current.has(id) && !timers.current.has(stored.id)) {
        dirty.current.delete(stored.id);
        markStatus(stored.id, null);
      }
    },
    [changeViews, commit, context, markStatus],
  );

  /** Sends one view to the store now. A draft, or a view nobody can name, is never sent. */
  const send = useCallback(
    (id: string, isDefault?: boolean) => {
      clearTimeout(timers.current.get(id));
      timers.current.delete(id);
      if (tableId === undefined) return;
      const known = viewsRef.current.find((view) => view.id === id);
      const tab = recordRef.current?.tabs.find((open) => open.id === id);
      // An open tab speaks for itself; a draft has no name to send.
      const openName = tab?.stored ? tab.name : null;
      const name = tab ? openName : (known?.name ?? null);
      const state = tab?.state ?? known?.state;
      if (name === null || !state) return;
      const view: SavedView = {id, name, isDefault: isDefault ?? known?.isDefault ?? false, state};
      changeViews((current) =>
        known ? current.map((stored) => (stored.id === id ? view : stored)) : [...current, view],
      );
      inFlight.current.set(id, (inFlight.current.get(id) ?? 0) + 1);
      markStatus(id, 'saving');
      const save = async () => {
        let stored: SavedView | null = null;
        try {
          stored = await store.save(tableId, view);
        } catch (error) {
          if (isDevelopment()) console.warn(`[DataTable] Could not save the view "${name}":`, error);
        }
        const left = (inFlight.current.get(id) ?? 1) - 1;
        if (left > 0) inFlight.current.set(id, left);
        else inFlight.current.delete(id);
        if (stored) settled(id, stored);
        else markStatus(id, 'failed');
      };
      void save();
    },
    [tableId, store, changeViews, markStatus, settled],
  );

  /** Sends the view 800 ms after the last change to it. */
  const schedule = useCallback(
    (id: string) => {
      if (!recordRef.current?.tabs.some((tab) => tab.id === id && tab.stored)) return;
      clearTimeout(timers.current.get(id));
      markStatus(id, 'saving');
      timers.current.set(
        id,
        setTimeout(() => send(id), SAVE_DELAY_MS),
      );
    },
    [markStatus, send],
  );

  const flush = useCallback(() => {
    // `send` deletes the entry it sends; a Map iterator tolerates that.
    for (const id of timers.current.keys()) send(id);
  }, [send]);

  // The record as resolved on mount may differ from storage (a new tab, another active one).
  useEffect(() => {
    if (tableId !== undefined && mounted) writeStoredRecord(tableId, mounted.record);
  }, [tableId, mounted]);

  // A change the debounce has not sent yet still reaches the store when the table goes away.
  useEffect(() => flush, [flush]);

  const dispatch = useCallback(
    (action: DeviceAction) => {
      const current = recordRef.current;
      if (!current) return;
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

  const retry = useCallback(() => {
    const id = recordRef.current?.activeId;
    if (id !== undefined) send(id);
  }, [send]);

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
      if (tableId === undefined) return;
      clearTimeout(timers.current.get(id));
      timers.current.delete(id);
      await store.remove(tableId, id);
      dirty.current.delete(id);
      markStatus(id, null);
      changeViews((current) => current.filter((view) => view.id !== id));
    },
    [tableId, store, markStatus, changeViews],
  );

  useEffect(() => {
    if (!mounted || tableId === undefined) return undefined;
    let cancelled = false;
    const load = async () => {
      let listed: SavedView[];
      try {
        listed = await store.list(tableId);
      } catch (error) {
        if (!cancelled && isDevelopment()) {
          console.warn(`[DataTable] Could not list the saved views for "${tableId}":`, error);
        }
        return;
      }
      const current = recordRef.current;
      if (cancelled || !current) return;
      changeViews(() => listed);
      const {record: next, apply: state} = reconcile(current, listed, {
        resolved: mounted,
        dirty: dirty.current,
        touched: touched.current,
        context,
      });
      commit(next);
      if (state) latest.current.apply(fromViewState(state, latest.current.options));
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [mounted, tableId, store, commit, changeViews, context]);

  if (!mounted || !record) return null;
  const front = activeOf(record);
  const status = front?.stored ? (pending.get(front.id) ?? 'saved') : null;
  return {record, views, initial: mounted.initial, status, dispatch, retry, setDefault, remove};
}
