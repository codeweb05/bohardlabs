/**
 * `fillHeight`: the arithmetic that sizes the scroll box, and the prop reaching it.
 *
 * jsdom lays nothing out, so every rect is zero and the window is 768 pixels tall. The
 * height and row math is tested as plain functions with the numbers a browser would
 * measure; the table tests check what the prop does with jsdom's zeros. The Chromium story
 * `FillHeight` checks the measured result on a real layout.
 */
import {afterEach, beforeEach, describe, expect, it} from 'vitest';

import {DataTable} from '../DataTable';
import type {TestRole} from '../test/test-utils';
import {generateTestRoles, parentOf, render, screen} from '../test/test-utils';
import type {DataTableColumnDef} from '../types';
import {DEFAULT_MIN_BODY_HEIGHT, fitWholeRows, resolveFillHeight, spaceForBox} from './useFillHeight';

describe('resolveFillHeight', () => {
  it('is off when unset or false', () => {
    expect(resolveFillHeight(undefined)).toBeUndefined();
    expect(resolveFillHeight(false)).toBeUndefined();
  });

  it('fills defaults for true and for an empty object', () => {
    const defaults = {minBodyHeight: DEFAULT_MIN_BODY_HEIGHT, wholeRows: true, bottomOffset: 0};
    expect(resolveFillHeight(true)).toEqual(defaults);
    expect(resolveFillHeight({})).toEqual(defaults);
  });

  it('keeps the options given and clamps negatives to zero', () => {
    expect(resolveFillHeight({minBodyHeight: -5, wholeRows: false, bottomOffset: -1})).toEqual({
      minBodyHeight: 0,
      wholeRows: false,
      bottomOffset: 0,
    });
    expect(resolveFillHeight({minBodyHeight: 120, bottomOffset: 48})).toEqual({
      minBodyHeight: 120,
      wholeRows: true,
      bottomOffset: 48,
    });
  });
});

describe('spaceForBox', () => {
  it('is the window less what sits above, around and below the box', () => {
    expect(spaceForBox({viewportHeight: 900, top: 120, chrome: 110, below: 24, minBodyHeight: 240})).toBe(646);
  });

  it('rounds down, so a fraction of a pixel never makes the page scroll', () => {
    expect(spaceForBox({viewportHeight: 900, top: 120.6, chrome: 110, below: 24, minBodyHeight: 240})).toBe(645);
  });

  it('never goes under the least the body is given', () => {
    expect(spaceForBox({viewportHeight: 400, top: 200, chrome: 110, below: 24, minBodyHeight: 240})).toBe(240);
  });
});

describe('fitWholeRows', () => {
  // A 56px header and 52px rows, the box's border adding 2px.
  const rows = (count: number) => Array.from({length: count}, (_, index) => 56 + 52 * (index + 1));

  it('ends the box on the last row that fits whole', () => {
    // 2 + 56 + 52 * 5 = 318 fits in 340; the sixth row would end at 370.
    expect(fitWholeRows({space: 340, fixed: 2, header: 56, rowBottoms: rows(10), minBodyHeight: 0})).toBe(318);
  });

  it('keeps the space when every row fits', () => {
    expect(fitWholeRows({space: 700, fixed: 2, header: 56, rowBottoms: rows(3), minBodyHeight: 240})).toBe(700);
  });

  it('keeps the space while there are no rows yet', () => {
    expect(fitWholeRows({space: 500, fixed: 2, header: 56, rowBottoms: [], minBodyHeight: 240})).toBe(500);
  });

  it('keeps the space rather than drop under the least', () => {
    // Trimmed to whole rows, 250 would become 214, under the least 240.
    expect(fitWholeRows({space: 250, fixed: 2, header: 56, rowBottoms: rows(10), minBodyHeight: 240})).toBe(250);
  });

  it('never exceeds the space, however tall the next row is', () => {
    // The first row's detail is open and 700px tall.
    expect(fitWholeRows({space: 640, fixed: 2, header: 56, rowBottoms: [108, 808], minBodyHeight: 240})).toBe(640);
  });
});

describe('DataTable fillHeight', () => {
  const columns: DataTableColumnDef<TestRole>[] = [{id: 'name', accessorKey: 'name', header: 'Name'}];
  const data = generateTestRoles(3);
  // The computed value rather than `toHaveStyle`, whose failure does not print what it found.
  const maxHeight = () => getComputedStyle(parentOf(screen.getByRole('table', {name: 'Roles'}))).maxHeight;

  // The body's own margin counts as space below the table; zero it so the numbers are the window's.
  beforeEach(() => {
    document.body.style.margin = '0';
  });
  afterEach(() => {
    document.body.style.margin = '';
  });

  it('caps the scroll box at the space under the table', () => {
    render(<DataTable columns={columns} data={data} fillHeight ariaLabel="Roles" />);

    // jsdom: a 768px window and no layout, less the table's own 1px bottom border.
    expect(maxHeight()).toBe('767px');
  });

  it('keeps the bottom offset free', () => {
    render(<DataTable columns={columns} data={data} fillHeight={{bottomOffset: 100}} ariaLabel="Roles" />);

    expect(maxHeight()).toBe('667px');
  });

  it('wins over maxHeight', () => {
    render(<DataTable columns={columns} data={data} fillHeight maxHeight={200} ariaLabel="Roles" />);

    expect(maxHeight()).toBe('767px');
  });

  it('is measured in the commit that brings the rows, not a frame later', () => {
    const {rerender} = render(<DataTable columns={columns} data={[]} isLoading fillHeight ariaLabel="Roles" />);

    rerender(<DataTable columns={columns} data={data} fillHeight ariaLabel="Roles" />);

    expect(maxHeight()).toBe('767px');
  });

  it('leaves maxHeight alone when off', () => {
    render(<DataTable columns={columns} data={data} fillHeight={false} maxHeight={200} ariaLabel="Roles" />);

    expect(maxHeight()).toBe('200px');
  });
});
