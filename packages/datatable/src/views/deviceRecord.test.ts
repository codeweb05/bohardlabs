import {describe, expect, it} from 'vitest';

import type {SavedViewState} from '../types';
import {
  reduceDeviceRecord,
  readDeviceRecord,
  type DeviceAction,
  type DeviceContext,
  type DeviceRecord,
  type DeviceTab,
} from './deviceRecord';

const DEFAULTS: SavedViewState = {version: 1, sorting: [], columnFilters: [], globalFilter: '', pageSize: 25};
const FAILED: SavedViewState = {...DEFAULTS, columnFilters: [{id: 'status', value: ['failed']}]};

function context(): DeviceContext {
  let next = 0;
  return {defaults: DEFAULTS, createId: () => `new-${++next}`};
}

const named = (id: string, name = id): DeviceTab => ({id, name, stored: true, state: FAILED});
const draft = (id: string): DeviceTab => ({id, name: null, stored: false, state: FAILED});

function record(tabs: DeviceTab[], activeId = tabs[0]?.id ?? ''): DeviceRecord {
  return {version: 1, tabs, activeId};
}

function reduce(state: DeviceRecord, action: DeviceAction): DeviceRecord {
  return reduceDeviceRecord(state, action, context());
}

const ids = (state: DeviceRecord) => state.tabs.map(({id}) => id);

describe('reduceDeviceRecord', () => {
  it('opens a draft on the column defaults', () => {
    const next = reduce(record([named('a')]), {type: 'openDraft'});
    expect(next.tabs[1]).toEqual({id: 'new-1', name: null, stored: false, state: DEFAULTS});
    expect(next.activeId).toBe('new-1');
  });

  it('opens a stored view at the end and activates it', () => {
    const next = reduce(record([named('a'), named('b')]), {type: 'open', tab: named('c')});
    expect(ids(next)).toEqual(['a', 'b', 'c']);
    expect(next.activeId).toBe('c');
  });

  it('activates a view that is already open instead of opening it twice', () => {
    const next = reduce(record([named('a'), named('b')]), {type: 'open', tab: named('a')});
    expect(ids(next)).toEqual(['a', 'b']);
    expect(next.activeId).toBe('a');
  });

  it('activates a tab', () => {
    expect(reduce(record([named('a'), named('b')]), {type: 'activate', id: 'b'}).activeId).toBe('b');
  });

  it('ignores an action on a tab that is not open', () => {
    const state = record([named('a')]);
    for (const action of [
      {type: 'activate', id: 'x'},
      {type: 'rename', id: 'x', name: 'X'},
      {type: 'duplicate', id: 'x', copyName: 'X copy'},
      {type: 'move', id: 'x', by: 1},
      {type: 'close', id: 'x'},
    ] satisfies DeviceAction[]) {
      expect(reduce(state, action)).toBe(state);
    }
  });

  it('closing the last tab leaves one draft on the defaults', () => {
    const next = reduce(record([named('a')]), {type: 'close', id: 'a'});
    expect(next).toEqual(record([{id: 'new-1', name: null, stored: false, state: DEFAULTS}]));
  });

  it('closing the active tab activates its neighbour', () => {
    const tabs = [named('a'), named('b'), named('c')];
    expect(reduce(record(tabs, 'b'), {type: 'close', id: 'b'}).activeId).toBe('c');
    // The last tab has no right neighbour, so the one on its left takes over.
    expect(reduce(record(tabs, 'c'), {type: 'close', id: 'c'}).activeId).toBe('b');
  });

  it('closing another tab keeps the active one', () => {
    const next = reduce(record([named('a'), named('b')], 'a'), {type: 'close', id: 'b'});
    expect(ids(next)).toEqual(['a']);
    expect(next.activeId).toBe('a');
  });

  it('renames a tab, and naming a draft makes it a stored view', () => {
    const next = reduce(record([draft('a')]), {type: 'rename', id: 'a', name: 'Failed'});
    expect(next.tabs[0]).toEqual({id: 'a', name: 'Failed', stored: true, state: FAILED});
  });

  it('places a duplicate right after its original, named with the copy label', () => {
    const next = reduce(record([named('a', 'Failed'), named('b')]), {
      type: 'duplicate',
      id: 'a',
      copyName: 'Failed copy',
    });
    expect(ids(next)).toEqual(['a', 'new-1', 'b']);
    expect(next.tabs[1]).toEqual({id: 'new-1', name: 'Failed copy', stored: true, state: FAILED});
    expect(next.activeId).toBe('new-1');
  });

  it('a duplicate of a draft is a draft', () => {
    const next = reduce(record([draft('a')]), {type: 'duplicate', id: 'a', copyName: 'Untitled view copy'});
    expect(next.tabs[1]).toEqual({id: 'new-1', name: null, stored: false, state: FAILED});
  });

  it('moves a tab left and right, clamped at the ends', () => {
    const state = record([named('a'), named('b'), named('c')]);
    expect(ids(reduce(state, {type: 'move', id: 'b', by: -1}))).toEqual(['b', 'a', 'c']);
    expect(ids(reduce(state, {type: 'move', id: 'b', by: 1}))).toEqual(['a', 'c', 'b']);
    expect(ids(reduce(state, {type: 'move', id: 'a', by: -1}))).toEqual(['a', 'b', 'c']);
    expect(ids(reduce(state, {type: 'move', id: 'c', by: 1}))).toEqual(['a', 'b', 'c']);
    // A drag moves further than one step.
    expect(ids(reduce(state, {type: 'move', id: 'a', by: 5}))).toEqual(['b', 'c', 'a']);
  });

  it('resets a tab to the defaults', () => {
    expect(reduce(record([named('a')]), {type: 'reset', id: 'a'}).tabs[0]?.state).toEqual(DEFAULTS);
  });

  it('updates a tab state', () => {
    const state = record([{...named('a'), state: DEFAULTS}]);
    expect(reduce(state, {type: 'update', id: 'a', state: FAILED}).tabs[0]?.state).toEqual(FAILED);
  });

  it('adopts a server id everywhere the old one appeared', () => {
    const next = reduce(record([named('a'), named('b')], 'a'), {type: 'adoptId', id: 'a', storedId: 'server-1'});
    expect(ids(next)).toEqual(['server-1', 'b']);
    expect(next.activeId).toBe('server-1');
  });

  it('adopts a server id for a tab behind another, leaving the one in front', () => {
    const next = reduce(record([named('a'), named('b')], 'a'), {type: 'adoptId', id: 'b', storedId: 'server-2'});
    expect(ids(next)).toEqual(['a', 'server-2']);
    expect(next.activeId).toBe('a');
  });

  it('turns a tab whose view was deleted elsewhere into a draft with its old name', () => {
    const next = reduce(record([named('a', 'Failed')]), {type: 'markDeleted', id: 'a'});
    expect(next.tabs[0]).toEqual({id: 'a', name: 'Failed', stored: false, state: FAILED});
  });
});

describe('readDeviceRecord', () => {
  const valid = record([named('a'), draft('b')], 'b');

  it('reads a record it wrote', () => {
    expect(readDeviceRecord(JSON.parse(JSON.stringify(valid)))).toEqual(valid);
  });

  it('reads a corrupt record as empty without throwing', () => {
    for (const value of [
      null,
      'record',
      [],
      {...valid, version: 2},
      {...valid, tabs: []},
      {...valid, tabs: 'a'},
      {...valid, tabs: [named('a'), 'b']},
      {...valid, tabs: [{...named('a'), id: 3}]},
      {...valid, tabs: [{...named('a'), name: 3}]},
      {...valid, tabs: [{...named('a'), stored: 'yes'}]},
      {...valid, tabs: [{...named('a'), state: {version: 9}}]},
      {...valid, tabs: [named('a'), named('a')]},
    ]) {
      expect(readDeviceRecord(value)).toBeNull();
    }
  });

  it('activates the first tab when the active id is not open', () => {
    expect(readDeviceRecord({...valid, activeId: 'gone'})?.activeId).toBe('a');
  });
});
