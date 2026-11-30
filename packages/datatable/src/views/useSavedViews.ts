import {useCallback, useEffect, useRef, useState} from 'react';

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
  /** Puts a tab's state into the live table. Called when the store replaces the tab in front. */
  readonly apply: (snapshot: Required<TableSnapshot>) => void;
}

export interface SavedViews {
  readonly record: DeviceRecord;
  /** The stored views, as the store last listed them. Empty until `list()` resolves. */
  readonly views: readonly SavedView[];
  /** The state the table starts from: the tab in front, at the URL's page when the URL chose it. */
  readonly initial: Required<TableSnapshot>;
  readonly dispatch: (action: DeviceAction) => void;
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
  const recordRef = useRef(record);
  // Tabs changed on this device and not yet saved. Their local copy wins over the server's.
  const dirty = useRef(new Set<string>());
  const touched = useRef(false);
  const latest = useRef({options, apply});
  useEffect(() => {
    latest.current = {options, apply};
  });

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

  // The record as resolved on mount may differ from storage (a new tab, another active one).
  useEffect(() => {
    if (tableId !== undefined && mounted) writeStoredRecord(tableId, mounted.record);
  }, [tableId, mounted]);

  const dispatch = useCallback(
    (action: DeviceAction) => {
      const current = recordRef.current;
      if (!current) return;
      touched.current = true;
      if (action.type === 'update') dirty.current.add(action.id);
      commit(reduceDeviceRecord(current, action, context));
    },
    [commit, context],
  );

  useEffect(() => {
    if (!mounted || tableId === undefined) return undefined;
    let cancelled = false;
    const load = async () => {
      let listed: SavedView[];
      try {
        listed = await (viewStore ?? createLocalViewStore()).list(tableId);
      } catch (error) {
        if (!cancelled && isDevelopment()) {
          console.warn(`[DataTable] Could not list the saved views for "${tableId}":`, error);
        }
        return;
      }
      const current = recordRef.current;
      if (cancelled || !current) return;
      setViews(listed);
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
  }, [mounted, tableId, viewStore, commit, context]);

  if (!mounted || !record) return null;
  return {record, views, initial: mounted.initial, dispatch};
}
