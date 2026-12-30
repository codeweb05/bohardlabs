import Box from '@mui/material/Box';
import type {ReactNode} from 'react';

export interface StatTileRowProps {
  /** The tiles. Anything works, but the row is sized for `StatTile`. */
  readonly children: ReactNode;
  /**
   * Names the row for assistive technology ("Device summary"). With it the row is a
   * `role="group"`; without it the row is a plain container.
   */
  readonly label?: string;
  /** The narrowest a tile gets before the row wraps, in pixels. Defaults to 180. */
  readonly minTileWidth?: number;
}

/**
 * A responsive row of tiles. Tiles share the width equally and wrap onto a new line once
 * each would be narrower than `minTileWidth`, so four tiles sit in one row on a desktop and
 * stack on a phone with no breakpoint props.
 *
 * @example
 * ```tsx
 * <StatTileRow label="Summary">
 *   <StatTile label="Open" value={12} />
 *   <StatTile label="Late" value={2} tone="warn" />
 * </StatTileRow>
 * ```
 */
export function StatTileRow({children, label, minTileWidth = 180}: Readonly<StatTileRowProps>) {
  return (
    <Box
      role={label ? 'group' : undefined}
      aria-label={label}
      sx={{
        display: 'grid',
        gap: 2,
        gridTemplateColumns: `repeat(auto-fit, minmax(min(${minTileWidth}px, 100%), 1fr))`,
      }}
    >
      {children}
    </Box>
  );
}
