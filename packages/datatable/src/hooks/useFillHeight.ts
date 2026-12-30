import {useLayoutEffect, useState, type RefObject} from 'react';

import type {FillHeightOptions} from '../types';

/** The least the body is given, in pixels, when `fillHeight` names none. */
export const DEFAULT_MIN_BODY_HEIGHT = 240;

export interface ResolvedFillHeight {
  readonly minBodyHeight: number;
  readonly wholeRows: boolean;
  readonly bottomOffset: number;
}

/** `fillHeight` as the hook reads it: `undefined` when it is off. */
export function resolveFillHeight(fillHeight: boolean | FillHeightOptions | undefined): ResolvedFillHeight | undefined {
  if (fillHeight === undefined || fillHeight === false) return undefined;
  const options = fillHeight === true ? {} : fillHeight;
  return {
    minBodyHeight: Math.max(0, options.minBodyHeight ?? DEFAULT_MIN_BODY_HEIGHT),
    wholeRows: options.wholeRows ?? true,
    bottomOffset: Math.max(0, options.bottomOffset ?? 0),
  };
}

export interface BoxSpace {
  /** The window's height. */
  readonly viewportHeight: number;
  /** The table's top edge, measured from the top of the page (or of the window, in fullscreen). */
  readonly top: number;
  /** The table's own height outside the scroll box: toolbar, chips, pager, border. */
  readonly chrome: number;
  /** What sits under the table down to the bottom of the page: the ancestors' padding and the consumer's offset. */
  readonly below: number;
  readonly minBodyHeight: number;
}

/** How tall the scroll box may be for the page to end at the bottom of the window, never under the least. */
export function spaceForBox({viewportHeight, top, chrome, below, minBodyHeight}: BoxSpace): number {
  return Math.max(minBodyHeight, Math.floor(viewportHeight - top - chrome - below));
}

export interface RowFit {
  /** The height the box may take. */
  readonly space: number;
  /** What the box holds besides the body rows: its border, a horizontal scroll bar, the totals row. */
  readonly fixed: number;
  /** The header row's height. */
  readonly header: number;
  /** Each body row's bottom edge, measured from the table's top, in order. */
  readonly rowBottoms: readonly number[];
  readonly minBodyHeight: number;
}

/**
 * The box's height trimmed so its bottom edge falls on a row border while the body is
 * scrolled to the top. Under the least the body is given, one more row is let in instead,
 * so the box never drops below it. Rows that all fit, or none yet, leave the space as it is.
 */
export function fitWholeRows({space, fixed, header, rowBottoms, minBodyHeight}: RowFit): number {
  let fitted = fixed + header;
  for (const bottom of rowBottoms) {
    const next = fixed + bottom;
    if (next > space) return fitted < minBodyHeight ? next : fitted;
    fitted = next;
  }
  return space;
}

function pixels(value: string): number {
  // A computed length is in pixels, such as `24px`.
  return Number.parseFloat(value) || 0;
}

/** The padding and border under the table on each ancestor, and the body's bottom margin. */
function spaceBelow(paper: HTMLElement): number {
  let total = 0;
  for (let node = paper.parentElement; node !== null; node = node.parentElement) {
    const style = getComputedStyle(node);
    total += pixels(style.paddingBottom) + pixels(style.borderBottomWidth);
    if (node === document.body) total += pixels(style.marginBottom);
  }
  return total;
}

function measureRows(box: HTMLElement, space: number, minBodyHeight: number): number {
  const table = box.querySelector<HTMLElement>(':scope > table');
  if (table === null) return space;
  const top = table.getBoundingClientRect().top;
  const footer = table.querySelector<HTMLElement>(':scope > tfoot')?.getBoundingClientRect().height ?? 0;
  const header = table.querySelector<HTMLElement>(':scope > thead')?.getBoundingClientRect().height ?? 0;
  const rowBottoms = Array.from(
    table.querySelectorAll<HTMLElement>(':scope > tbody > tr'),
    (row) => row.getBoundingClientRect().bottom - top,
  );
  return fitWholeRows({space, fixed: box.offsetHeight - box.clientHeight + footer, header, rowBottoms, minBodyHeight});
}

interface FillHeightArgs {
  readonly options: ResolvedFillHeight | undefined;
  /** The table's outer element: the `Paper`. */
  readonly paperRef: RefObject<HTMLElement | null>;
  /** The scroll box the height caps; absent while loading, empty, failed or in card view. */
  readonly boxRef: RefObject<HTMLElement | null>;
  /** In fullscreen the table covers the window from its top, with nothing under it. */
  readonly isFullscreen: boolean;
}

/**
 * `fillHeight`: the scroll box's height for the table to end at the bottom of the window,
 * so the body is the only thing that scrolls. Measured before the first paint and again
 * whenever the fit may change: the window, the page or the table resized (a toolbar that
 * wraps, a bulk action bar, a banner above), and rows swapped at the same height. Returns
 * `undefined` while off.
 */
export function useFillHeight({options, paperRef, boxRef, isFullscreen}: FillHeightArgs): number | undefined {
  const minBodyHeight = options?.minBodyHeight ?? DEFAULT_MIN_BODY_HEIGHT;
  const wholeRows = options?.wholeRows ?? true;
  const bottomOffset = options?.bottomOffset ?? 0;
  const enabled = options !== undefined;
  const [height, setHeight] = useState(minBodyHeight);

  useLayoutEffect(() => {
    const paper = paperRef.current;
    if (!enabled || paper === null) return undefined;
    const resize = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(() => measure());
    function measure() {
      const box = boxRef.current;
      if (box === null || paper === null) return;
      // The table's height does not follow the box's, so watching it cannot loop; once the
      // box is capped, a density toggle or a resized column moves only the table.
      const table = box.querySelector<HTMLElement>(':scope > table');
      if (table !== null) resize?.observe(table);
      const rect = paper.getBoundingClientRect();
      const space = spaceForBox({
        viewportHeight: window.innerHeight,
        top: isFullscreen ? rect.top : rect.top + window.scrollY,
        chrome: paper.offsetHeight - box.offsetHeight,
        below: isFullscreen ? 0 : spaceBelow(paper) + bottomOffset,
        minBodyHeight,
      });
      setHeight(wholeRows ? measureRows(box, space, minBodyHeight) : space);
    }
    measure();
    resize?.observe(paper);
    resize?.observe(document.documentElement);
    // Rows swapped at the same height resize nothing; one measure a frame covers a burst.
    let frame: number | undefined;
    const mutations = new MutationObserver(() => {
      frame ??= requestAnimationFrame(() => {
        frame = undefined;
        measure();
      });
    });
    mutations.observe(paper, {childList: true, subtree: true});
    window.addEventListener('resize', measure);
    return () => {
      resize?.disconnect();
      mutations.disconnect();
      if (frame !== undefined) cancelAnimationFrame(frame);
      window.removeEventListener('resize', measure);
    };
  }, [enabled, minBodyHeight, wholeRows, bottomOffset, isFullscreen, paperRef, boxRef]);

  return enabled ? height : undefined;
}
