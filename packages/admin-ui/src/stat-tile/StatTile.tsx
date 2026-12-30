import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import Paper from '@mui/material/Paper';
import Skeleton from '@mui/material/Skeleton';
import Typography from '@mui/material/Typography';
import type {ReactNode} from 'react';

import {toneColor, type StatusTone} from '../tone.js';

/**
 * A link or button under the tile's value. Give `href` for navigation (it renders an `<a>`),
 * `onClick` for an action, or both for a link that also reports the click.
 */
export interface StatTileAction {
  /** The visible text of the link or button. */
  readonly label: string;
  /** Called when the action is clicked. */
  readonly onClick?: () => void;
  /** Renders the action as a link to this address. */
  readonly href?: string;
}

export interface StatTileProps {
  /** What the number is, above it: "Open tickets". */
  readonly label: ReactNode;
  /** The figure itself. Formatting (units, thousands separators) is the caller's. */
  readonly value: ReactNode;
  /** A line under the value: a comparison, a timestamp, a hint. */
  readonly secondary?: ReactNode;
  /** The accent colour, from the theme palette. Defaults to `neutral`. */
  readonly tone?: StatusTone;
  /** A link or button under the value. Rendered outside the clickable area, never inside it. */
  readonly action?: StatTileAction;
  /** Shows a placeholder in place of the value and secondary line, and marks the tile busy. */
  readonly loading?: boolean;
  /**
   * Marks the tile as the active one. With `onClick` this is the pressed state of a toggle
   * (`aria-pressed`), which is how a row of tiles works as a filter.
   */
  readonly selected?: boolean;
  /**
   * Makes the tile's body a button. Use it for a tile that toggles a filter, paired with
   * `selected`. Without it the tile is static text and `selected` is visual only.
   */
  readonly onClick?: () => void;
}

/**
 * One figure on a dashboard: a label, a value, an optional secondary line and a tone.
 *
 * Clickable when given `onClick`, in which case the body is a toggle button whose pressed
 * state is `selected`. The optional `action` sits below the body, so a tile can both filter
 * and link somewhere without nesting one control inside another.
 *
 * @example
 * ```tsx
 * <StatTile
 *   label="Offline"
 *   value={3}
 *   tone="warn"
 *   selected={filter === 'offline'}
 *   onClick={() => toggle('offline')}
 * />
 * ```
 */
export function StatTile({
  label,
  value,
  secondary,
  tone = 'neutral',
  action,
  loading = false,
  selected = false,
  onClick,
}: Readonly<StatTileProps>) {
  const body = (
    <Box
      component="span"
      sx={{display: 'flex', flexDirection: 'column', gap: 0.5, width: '100%', textAlign: 'start', p: 2}}
    >
      <Typography component="span" variant="body2" sx={{color: 'text.secondary'}}>
        {label}
      </Typography>
      <Typography component="span" variant="h5" sx={{color: 'text.primary'}}>
        {loading ? <Skeleton variant="text" width="40%" /> : value}
      </Typography>
      {secondary != null && (
        <Typography component="span" variant="caption" sx={{color: 'text.secondary'}}>
          {loading ? <Skeleton variant="text" width="70%" /> : secondary}
        </Typography>
      )}
    </Box>
  );

  return (
    <Paper
      variant="outlined"
      aria-busy={loading || undefined}
      data-tone={tone}
      data-testid="stat-tile"
      sx={{
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        // The selected border goes first, so the tone's left edge stays on top of it.
        ...(selected && {borderColor: 'primary.main', bgcolor: 'action.selected'}),
        borderLeftWidth: 4,
        borderLeftColor: toneColor(tone),
      }}
    >
      {onClick ? (
        <ButtonBase
          aria-pressed={selected}
          onClick={() => onClick()}
          focusRipple
          // Grows with the tile: a row stretches its tiles to one height, and all of it is clickable.
          sx={{display: 'flex', flexGrow: 1, alignItems: 'stretch', '&:hover': {bgcolor: 'action.hover'}}}
        >
          {body}
        </ButtonBase>
      ) : (
        body
      )}
      {action && (
        <Box sx={{px: 1, pb: 1}}>
          {action.href ? (
            <Button size="small" component="a" href={action.href} onClick={() => action.onClick?.()}>
              {action.label}
            </Button>
          ) : (
            <Button size="small" onClick={() => action.onClick?.()}>
              {action.label}
            </Button>
          )}
        </Box>
      )}
    </Paper>
  );
}
