import {describe, expect, it} from 'vitest';

import {initialOf} from './appName.js';

describe('initialOf', () => {
  it("upper-cases the first letter of the app's name", () => {
    expect(initialOf('  acme')).toBe('A');
  });

  it('keeps an emoji made of several code points whole', () => {
    expect(initialOf('👩‍💻 Studio')).toBe('👩‍💻');
    expect(initialOf('🇮🇳 Shop')).toBe('🇮🇳');
  });

  it('keeps a letter and its combining accent together', () => {
    expect(initialOf('e\u0301clair')).toBe('E\u0301');
  });

  it('gives nothing for an empty name', () => {
    expect(initialOf('   ')).toBe('');
  });
});
