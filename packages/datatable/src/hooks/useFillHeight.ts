import {useLayoutEffect, useState, type RefCallback, type RefObject} from 'react';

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
  /** The scroll box's top edge with everything around it scrolled to the top. */
  readonly top: number;
  /** The table's own height under the scroll box: the pager. */
  readonly chrome: number;
  /** What sits under the table: padding, borders and margins, and the consumer's offset. */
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
  /** What the box holds besides the table: its border and a horizontal scroll bar. */
  readonly fixed: number;
  /** The header row's height. */
  readonly header: number;
  /** Each row's bottom edge, the totals row's last, measured from the table's top. */
  readonly rowBottoms: readonly number[];
  readonly minBodyHeight: number;
}

/**
 * The box's height trimmed so its bottom edge falls on a row border while the body is
 * scrolled to the top. Never more than the space. Where trimming would go under the least
 * the body is given, or the rows all fit, or there are none yet, the space stays as it is.
 */
export function fitWholeRows({space, fixed, header, rowBottoms, minBodyHeight}: RowFit): number {
  let fitted = fixed + header;
  for (const bottom of rowBottoms) {
    const next = fixed + bottom;
    if (next > space) return fitted < minBodyHeight ? space : fitted;
    fitted = next;
  }
  return space;
}

function pixels(value: string): number {
  // A computed length is in pixels, such as `24px`.
  return Number.parseFloat(value) || 0;
}

/**
 * The elements around `element`, innermost first, out to the page or to the first one fixed
 * to the window (a dialog, the table itself in fullscreen), which nothing outside can move.
 */
function containersOf(element: HTMLElement): HTMLElement[] {
  const containers: HTMLElement[] = [];
  for (let node = element.parentElement; node !== null; node = node.parentElement) {
    containers.push(node);
    if (getComputedStyle(node).position === 'fixed') break;
  }
  return containers;
}

/** The padding, border and margin under the content of each container. */
function spaceBelow(containers: readonly HTMLElement[]): number {
  let total = 0;
  for (const node of containers) {
    const style = getComputedStyle(node);
    total += pixels(style.paddingBottom) + pixels(style.borderBottomWidth);
    // In a flex or grid parent an `auto` margin computes to the free space itself, which
    // would hold the box at whatever height it has, so margins there are not counted.
    const parentDisplay = node.parentElement === null ? '' : getComputedStyle(node.parentElement).display;
    if (style.position !== 'fixed' && !/flex|grid/.test(parentDisplay)) total += pixels(style.marginBottom);
  }
  return total;
}

/**
 * The height of what the table draws under the scroll box. Added up rather than taken from
 * the table's own height, which in fullscreen, or stretched by a host's layout, also holds
 * the empty space the box is meant to fill.
 */
function heightUnderBox(box: HTMLElement, paper: HTMLElement): number {
  let content: Element = box;
  while (content.parentElement !== null && content.parentElement !== paper) content = content.parentElement;
  let total = 0;
  for (let node = content.nextElementSibling; node !== null; node = node.nextElementSibling) {
    total += node.getBoundingClientRect().height;
  }
  return total;
}

function measureRows(box: HTMLElement, space: number, minBodyHeight: number): number {
  const table = box.querySelector<HTMLElement>(':scope > table');
  if (table === null) return space;
  const top = table.getBoundingClientRect().top;
  const header = table.querySelector<HTMLElement>(':scope > thead')?.getBoundingClientRect().height ?? 0;
  const rowBottoms = Array.from(
    // The totals row is not sticky: it scrolls after the last body row, as one more row.
    table.querySelectorAll<HTMLElement>(':scope > tbody > tr, :scope > tfoot > tr'),
    (row) => row.getBoundingClientRect().bottom - top,
  );
  return fitWholeRows({space, fixed: box.offsetHeight - box.clientHeight, header, rowBottoms, minBodyHeight});
}

interface FillHeightArgs {
  readonly options: ResolvedFillHeight | undefined;
  /** The table's outer element: the `Paper`. */
  readonly paperRef: RefObject<HTMLElement | null>;
  /** In fullscreen the table covers the window, so `bottomOffset` has nothing to clear. */
  readonly isFullscreen: boolean;
}

export interface FillHeight {
  /** The scroll box's height; `undefined` while off. */
  readonly height: number | undefined;
  /** For the scroll box, which is absent while loading, empty, failed or in card view. */
  readonly scrollRef: RefCallback<HTMLElement> | undefined;
}

/**
 * `fillHeight`: the scroll box's height for the table to end at the bottom of the window,
 * so the body is the only thing that scrolls. Measured before the box first paints and again
 * whenever the fit may change: the window, the page or the table resized (a toolbar that
 * wraps, a bulk action bar), something around the table resized, added or removed (a banner
 * above), and rows swapped at the same height.
 */
export function useFillHeight({options, paperRef, isFullscreen}: FillHeightArgs): FillHeight {
  const minBodyHeight = options?.minBodyHeight ?? DEFAULT_MIN_BODY_HEIGHT;
  const wholeRows = options?.wholeRows ?? true;
  const bottomOffset = isFullscreen ? 0 : (options?.bottomOffset ?? 0);
  const enabled = options !== undefined;
  const [height, setHeight] = useState(minBodyHeight);
  // State rather than a ref object: the box mounting has to run the effect, in the same commit.
  const [box, setBox] = useState<HTMLElement | null>(null);

  useLayoutEffect(() => {
    const paper = paperRef.current;
    if (!enabled || box === null || paper === null) return undefined;
    const resize = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(() => measure());
    // Rows swapped at the same height resize nothing; one measure a frame covers a burst.
    let frame: number | undefined;
    const mutations = new MutationObserver(() => {
      frame ??= requestAnimationFrame(() => {
        frame = undefined;
        measure();
      });
    });
    const watched = new WeakSet<Element>();
    function watchSize(element: Element) {
      if (watched.has(element)) return;
      watched.add(element);
      resize?.observe(element);
    }
    function measure() {
      if (box === null || paper === null) return;
      const containers = containersOf(box);
      // The table's height does not follow the box's, so watching it cannot loop; once the
      // box is capped, a density toggle or a resized column moves only the table.
      const table = box.querySelector<HTMLElement>(':scope > table');
      if (table !== null) watchSize(table);
      // In a fixed-height layout a banner moves the table without resizing anything around
      // it, so its neighbours are watched too, at every level.
      const outside = containers.slice(containers.indexOf(paper));
      for (const container of outside) {
        watchSize(container);
        for (const neighbour of container.parentElement?.children ?? []) watchSize(neighbour);
      }
      const space = spaceForBox({
        viewportHeight: window.innerHeight,
        // The page's own scroll is the root element's `scrollTop`, the last container's.
        top: containers.reduce((top, node) => top + node.scrollTop, box.getBoundingClientRect().top),
        chrome: heightUnderBox(box, paper),
        below: spaceBelow(outside) + bottomOffset,
        minBodyHeight,
      });
      setHeight(wholeRows ? measureRows(box, space, minBodyHeight) : space);
    }
    measure();
    mutations.observe(paper, {childList: true, subtree: true});
    for (let node = paper.parentElement; node !== null; node = node.parentElement) {
      mutations.observe(node, {childList: true});
    }
    window.addEventListener('resize', measure);
    return () => {
      resize?.disconnect();
      mutations.disconnect();
      if (frame !== undefined) cancelAnimationFrame(frame);
      window.removeEventListener('resize', measure);
    };
  }, [enabled, box, minBodyHeight, wholeRows, bottomOffset, isFullscreen, paperRef]);

  return enabled ? {height, scrollRef: setBox} : {height: undefined, scrollRef: undefined};
}
