import {createTheme} from '@mui/material';
import {describe, expect, it} from 'vitest';

import {primaryOnTint} from './primaryOnTint';

describe('primaryOnTint', () => {
  it('takes primary.dark in light mode, where primary.main is under AA on the tints', () => {
    const theme = createTheme({palette: {mode: 'light'}});
    expect(primaryOnTint(theme)).toBe(theme.palette.primary.dark);
  });

  it('keeps primary.main in dark mode, where the darker token would lose contrast', () => {
    const theme = createTheme({palette: {mode: 'dark'}});
    expect(primaryOnTint(theme)).toBe(theme.palette.primary.main);
  });
});
