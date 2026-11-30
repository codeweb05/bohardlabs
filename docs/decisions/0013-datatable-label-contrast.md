# 0013. The table darkens its primary labels on its own tints

**Status:** decided, 2026-11-30. Answers open question A.

## Context

Two labels sit on tints the table paints itself: the active-filter chip in the toolbar, and
the buttons on the bulk bar's primary wash (6% of `primary.main` in light mode, 8% in dark).
Under stock MUI both were drawn in `primary.main`. In light mode that is #1976d2 on #f1f7fc,
4.26:1, under the 4.5:1 that axe and WCAG AA ask of 13px text. The `color-contrast` rule was
switched off on the affected stories until someone decided whether the library or the
consumer's theme owns that number.

## Decision

The table owns it, because it owns the tint. Those labels read `primary.dark` in light mode
and keep `primary.main` in dark mode, where the darker token would lower the contrast instead
of raising it. Both are theme tokens, so a consumer's palette still decides the hue. A bulk
action with its own `color` keeps it; that colour is the consumer's choice.

Measured under stock MUI against the tinted background each label sits on:

| Label              | Mode  | Before                | After                |
| ------------------ | ----- | --------------------- | -------------------- |
| Bulk bar button    | light | `primary.main`, 4.26  | `primary.dark`, 5.32 |
| Active-filter chip | light | `primary.main`, 4.52  | `primary.dark`, 5.64 |
| Bulk bar button    | dark  | `primary.main`, 9.30  | unchanged            |
| Active-filter chip | dark  | `primary.main`, 10.27 | unchanged            |

## What follows

- The `color-contrast` opt-outs come off the stories, so the a11y run now guards these labels.
- A patch, since no signature changes; the changeset says the labels are darker in light mode.
- A theme with a light `primary.dark` can still fail. The table reads the token and does not
  check it.
