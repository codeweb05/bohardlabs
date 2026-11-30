import {isRecord} from '../isRecord';
import type {SavedViewState} from '../types';
import {readViewState} from './viewState';

/**
 * One open tab on this device. `stored` says whether the view is in the store: a draft is not, and
 * neither is a view deleted elsewhere, which keeps its old name until the user names it again.
 */
export interface DeviceTab {
  readonly id: string;
  readonly name: string | null;
  readonly stored: boolean;
  readonly state: SavedViewState;
}

/** The tabs open on this device, in order, and the one in front. */
export interface DeviceRecord {
  readonly version: 1;
  readonly tabs: readonly DeviceTab[];
  readonly activeId: string;
}

export type DeviceAction =
  | {readonly type: 'openDraft'}
  | {readonly type: 'open'; readonly tab: DeviceTab}
  | {readonly type: 'activate'; readonly id: string}
  | {readonly type: 'close'; readonly id: string}
  | {readonly type: 'rename'; readonly id: string; readonly name: string}
  | {readonly type: 'duplicate'; readonly id: string; readonly copyName: string}
  | {readonly type: 'move'; readonly id: string; readonly by: number}
  | {readonly type: 'reset'; readonly id: string}
  | {readonly type: 'update'; readonly id: string; readonly state: SavedViewState}
  | {readonly type: 'adoptId'; readonly id: string; readonly storedId: string}
  | {readonly type: 'markDeleted'; readonly id: string};

/** What the reducer cannot know on its own: the column defaults, and where new ids come from. */
export interface DeviceContext {
  readonly defaults: SavedViewState;
  readonly createId: () => string;
}

function draftTab(context: DeviceContext): DeviceTab {
  return {id: context.createId(), name: null, stored: false, state: context.defaults};
}

function replaceTab(record: DeviceRecord, index: number, tab: DeviceTab): DeviceRecord {
  return {...record, tabs: record.tabs.map((current, at) => (at === index ? tab : current))};
}

function closeTab(record: DeviceRecord, index: number, context: DeviceContext): DeviceRecord {
  // The right neighbour takes over, or the left one when the closed tab was last.
  const neighbour = record.tabs[index + 1] ?? record.tabs[index - 1];
  if (!neighbour) {
    const draft = draftTab(context);
    return {version: 1, tabs: [draft], activeId: draft.id};
  }
  const tabs = record.tabs.filter((_, at) => at !== index);
  if (record.tabs[index]?.id !== record.activeId) return {...record, tabs};
  return {...record, tabs, activeId: neighbour.id};
}

function moveTab(record: DeviceRecord, index: number, by: number): DeviceRecord {
  const to = Math.max(0, Math.min(record.tabs.length - 1, index + by));
  if (to === index) return record;
  const tabs = [...record.tabs];
  tabs.splice(to, 0, ...tabs.splice(index, 1));
  return {...record, tabs};
}

/** The device record after one user action. An action on a tab that is not open changes nothing. */
export function reduceDeviceRecord(record: DeviceRecord, action: DeviceAction, context: DeviceContext): DeviceRecord {
  if (action.type === 'openDraft') {
    const draft = draftTab(context);
    return {...record, tabs: [...record.tabs, draft], activeId: draft.id};
  }
  if (action.type === 'open') {
    const open = record.tabs.some(({id}) => id === action.tab.id);
    return {...record, tabs: open ? record.tabs : [...record.tabs, action.tab], activeId: action.tab.id};
  }
  const index = record.tabs.findIndex(({id}) => id === action.id);
  const tab = record.tabs[index];
  if (!tab) return record;
  switch (action.type) {
    case 'activate':
      return {...record, activeId: tab.id};
    case 'close':
      return closeTab(record, index, context);
    case 'rename':
      return replaceTab(record, index, {...tab, name: action.name, stored: true});
    case 'duplicate': {
      const copy: DeviceTab = {
        id: context.createId(),
        name: tab.stored ? action.copyName : null,
        stored: tab.stored,
        state: tab.state,
      };
      const tabs = [...record.tabs.slice(0, index + 1), copy, ...record.tabs.slice(index + 1)];
      return {...record, tabs, activeId: copy.id};
    }
    case 'move':
      return moveTab(record, index, action.by);
    case 'reset':
      return replaceTab(record, index, {...tab, state: context.defaults});
    case 'update':
      return replaceTab(record, index, {...tab, state: action.state});
    case 'adoptId':
      return {
        ...replaceTab(record, index, {...tab, id: action.storedId}),
        activeId: record.activeId === tab.id ? action.storedId : record.activeId,
      };
    case 'markDeleted':
      return replaceTab(record, index, {...tab, stored: false});
  }
}

function readTab(value: unknown): DeviceTab | null {
  if (!isRecord(value)) return null;
  const {id, name, stored} = value;
  if (typeof id !== 'string' || id === '' || typeof stored !== 'boolean') return null;
  if (name !== null && typeof name !== 'string') return null;
  const state = readViewState(value.state);
  return state && {id, name, stored, state};
}

/**
 * The device record kept in storage, or `null` when it is not one this build can read. Never
 * throws. An active id that is no longer open falls back to the first tab.
 */
export function readDeviceRecord(value: unknown): DeviceRecord | null {
  if (!isRecord(value)) return null;
  const {version, tabs, activeId} = value;
  if (version !== 1 || !Array.isArray(tabs)) return null;
  const read: DeviceTab[] = [];
  for (const item of tabs) {
    const tab = readTab(item);
    if (!tab || read.some(({id}) => id === tab.id)) return null;
    read.push(tab);
  }
  // No tabs at all leaves nothing to put in front, which is no record.
  const active = read.find(({id}) => id === activeId) ?? read[0];
  return active ? {version: 1, tabs: read, activeId: active.id} : null;
}

/**
 * The stored views this device changed and the store had not confirmed when the record was last
 * written, kept beside the record so the next visit keeps them and sends them again.
 */
export function readUnsaved(value: unknown): readonly string[] {
  if (!isRecord(value) || !Array.isArray(value.unsaved)) return [];
  return value.unsaved.filter((id): id is string => typeof id === 'string');
}
