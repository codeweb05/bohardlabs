import {describe, expect, it} from 'vitest';

import {
  IDLE,
  isStepKey,
  pageCrossing,
  rowDetailIndex,
  rowDetailTotal,
  type PageCrossing,
  type StepKeyEvent,
} from './rowDetailMath';

function key(value: string, rest: Partial<StepKeyEvent> = {}): StepKeyEvent {
  return {key: value, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, target: null, ...rest};
}

function from(markup: string, selector: string): Element | null {
  const host = document.createElement('div');
  host.innerHTML = markup;
  return host.querySelector(selector);
}

/** Next was pressed on the last row of page 0, whose first row was `a`. */
const NEXT: PageCrossing = pageCrossing(IDLE, {type: 'start', direction: 'next', fromPage: 0, firstIdBefore: 'a'});
const PREVIOUS: PageCrossing = pageCrossing(IDLE, {
  type: 'start',
  direction: 'previous',
  fromPage: 1,
  firstIdBefore: 'k',
});

const arrived = (pageIndex: number, rowIds: readonly string[], rest: {loading?: boolean; error?: boolean} = {}) =>
  ({type: 'data', pageIndex, rowIds, loading: rest.loading ?? false, error: rest.error ?? false}) as const;

describe('rowDetailIndex', () => {
  it('counts across pages', () => {
    expect(rowDetailIndex({pageIndex: 1, pageSize: 25, indexOnPage: 2})).toBe(28);
  });

  it('starts at one', () => {
    expect(rowDetailIndex({pageIndex: 0, pageSize: 10, indexOnPage: 0})).toBe(1);
  });
});

describe('rowDetailTotal', () => {
  it('uses totalRows in server mode and the filtered count in client mode', () => {
    expect(rowDetailTotal({manual: true, totalRows: 248, filteredCount: 25})).toBe(248);
    expect(rowDetailTotal({manual: false, totalRows: 248, filteredCount: 25})).toBe(25);
  });

  it('falls back to the rows it holds when server mode has no totalRows, as the pager does', () => {
    expect(rowDetailTotal({manual: true, totalRows: undefined, filteredCount: 25})).toBe(25);
  });
});

describe('isStepKey', () => {
  it('maps J and ArrowDown to next, K and ArrowUp to previous', () => {
    expect(isStepKey(key('j'))).toBe('next');
    expect(isStepKey(key('J'))).toBe('next');
    expect(isStepKey(key('ArrowDown'))).toBe('next');
    expect(isStepKey(key('k'))).toBe('previous');
    expect(isStepKey(key('K'))).toBe('previous');
    expect(isStepKey(key('ArrowUp'))).toBe('previous');
  });

  it('ignores every other key', () => {
    expect(isStepKey(key('Escape'))).toBeNull();
    expect(isStepKey(key('ArrowLeft'))).toBeNull();
  });

  it('ignores keys with a modifier', () => {
    expect(isStepKey(key('j', {altKey: true}))).toBeNull();
    expect(isStepKey(key('j', {ctrlKey: true}))).toBeNull();
    expect(isStepKey(key('j', {metaKey: true}))).toBeNull();
    expect(isStepKey(key('ArrowDown', {shiftKey: true}))).toBeNull();
  });

  it('ignores keys from an input, textarea, select, contenteditable, slider or listbox', () => {
    const targets = [
      from('<input>', 'input'),
      from('<textarea></textarea>', 'textarea'),
      from('<select></select>', 'select'),
      from('<div contenteditable="true"><b>text</b></div>', 'b'),
      from('<span role="slider" tabindex="0"></span>', 'span'),
      from('<ul role="listbox"><li role="option">One</li></ul>', 'li'),
    ];
    for (const target of targets) expect(isStepKey(key('j', {target}))).toBeNull();
  });

  it('steps from an ordinary element, and from one whose editing is switched off', () => {
    expect(isStepKey(key('j', {target: from('<button>Next</button>', 'button')}))).toBe('next');
    expect(isStepKey(key('k', {target: from('<div contenteditable="false">x</div>', 'div')}))).toBe('previous');
  });
});

describe('pageCrossing', () => {
  it('starts pending in the direction it was asked', () => {
    expect(NEXT).toEqual({status: 'pending', direction: 'next', fromPage: 0, firstIdBefore: 'a'});
  });

  it('settles to the first row on next when the page changed and the first id differs', () => {
    expect(pageCrossing(NEXT, arrived(1, ['k', 'l', 'm']))).toEqual({
      status: 'settled',
      openId: 'k',
      blocked: null,
      fromPage: 0,
    });
  });

  it('settles to the last row on previous', () => {
    expect(pageCrossing(PREVIOUS, arrived(0, ['a', 'b', 'c']))).toEqual({
      status: 'settled',
      openId: 'c',
      blocked: null,
      fromPage: 1,
    });
  });

  it('stays pending while data still holds the old page', () => {
    // The page has not moved yet.
    expect(pageCrossing(NEXT, arrived(0, ['a', 'b']))).toBe(NEXT);
    // `placeholderData` keeps the old rows on screen under the new page index.
    expect(pageCrossing(NEXT, arrived(1, ['a', 'b']))).toBe(NEXT);
    // The request is still out.
    expect(pageCrossing(NEXT, arrived(1, ['k'], {loading: true}))).toBe(NEXT);
  });

  it('gives up after the timeout and re-enables navigation on the current row', () => {
    expect(pageCrossing(NEXT, {type: 'timeout'})).toBe(IDLE);
  });

  it('stays on the current row and disables next on an empty page or an error', () => {
    const blocked = {status: 'settled', openId: null, blocked: 'next', fromPage: 0};
    expect(pageCrossing(NEXT, arrived(1, []))).toEqual(blocked);
    expect(pageCrossing(NEXT, arrived(1, ['a'], {error: true}))).toEqual(blocked);
  });

  it('ignores data and timeouts when no page is being crossed', () => {
    const settled = pageCrossing(NEXT, arrived(1, ['k']));
    expect(pageCrossing(IDLE, arrived(1, ['k']))).toBe(IDLE);
    expect(pageCrossing(settled, arrived(2, ['u']))).toBe(settled);
    expect(pageCrossing(settled, {type: 'timeout'})).toBe(settled);
  });

  it('goes back to idle on reset, from any state', () => {
    expect(pageCrossing(NEXT, {type: 'reset'})).toBe(IDLE);
    expect(pageCrossing(pageCrossing(NEXT, arrived(1, [])), {type: 'reset'})).toBe(IDLE);
  });
});
