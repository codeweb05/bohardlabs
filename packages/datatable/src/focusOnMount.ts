/**
 * A ref that moves focus to its element once, when it mounts. Stable, so React never re-runs it.
 * Used in place of `autoFocus` for something that just opened (jsx-a11y `no-autofocus`).
 */
export const focusOnMount = (node: HTMLElement | null) => node?.focus();
