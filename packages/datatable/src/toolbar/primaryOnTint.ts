import type {Theme} from '@mui/material';

/**
 * The primary colour for a label that sits on one of the table's tints: the active-filter
 * chip and the Reset filters button on the toolbar, and the buttons on the bulk bar's
 * primary wash. Stock MUI's light `primary.main`
 * measures 4.26:1 on that wash, under AA, so light mode takes `primary.dark`. In dark mode
 * the darker token loses contrast instead of gaining it, so `primary.main` stays.
 * See docs/decisions/0013-datatable-label-contrast.md.
 */
export const primaryOnTint = (theme: Theme): string =>
  theme.palette.mode === 'dark' ? theme.palette.primary.main : theme.palette.primary.dark;
