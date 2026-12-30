import {describe, expect, it} from 'vitest';

import {toneColor, type StatusTone} from './tone.js';

describe('toneColor', () => {
  it.each([
    ['neutral', 'text.disabled'],
    ['ok', 'success.main'],
    ['warn', 'warning.main'],
    ['error', 'error.main'],
    ['info', 'info.main'],
  ] as const)('maps %s to %s', (tone, path) => {
    expect(toneColor(tone)).toBe(path);
  });

  it('falls back to neutral for a missing or unknown tone', () => {
    expect(toneColor(null)).toBe('text.disabled');
    expect(toneColor(undefined)).toBe('text.disabled');
    // A consumer passing an API string the type does not know, including a prototype key.
    expect(toneColor('critical' as StatusTone)).toBe('text.disabled');
    expect(toneColor('toString' as StatusTone)).toBe('text.disabled');
  });
});
