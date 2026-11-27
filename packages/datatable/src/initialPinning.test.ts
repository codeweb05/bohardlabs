import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

// A fresh module per test: the warning is once per page load, held in module state.
async function load() {
  vi.resetModules();
  const {readInitialPinning} = await import('./initialPinning');
  return readInitialPinning;
}

describe('readInitialPinning', () => {
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('reads a missing prop, or one with a side left out, as empty on that side', async () => {
    const readInitialPinning = await load();

    expect(readInitialPinning(undefined)).toEqual({start: [], end: []});
    expect(readInitialPinning({})).toEqual({start: [], end: []});
    expect(readInitialPinning({start: ['name']})).toEqual({start: ['name'], end: []});
    expect(readInitialPinning({end: ['total']})).toEqual({start: [], end: ['total']});
    expect(console.warn).not.toHaveBeenCalled();
  });

  it('reads left and right as start and end and warns once in development', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    const readInitialPinning = await load();

    expect(readInitialPinning({left: ['name']})).toEqual({start: ['name'], end: []});
    expect(readInitialPinning({right: ['total']})).toEqual({start: [], end: ['total']});

    expect(console.warn).toHaveBeenCalledOnce();
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('initialColumnPinning takes {start, end}'));
  });

  it('reads the deprecated shape without a warning in production', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const readInitialPinning = await load();

    expect(readInitialPinning({left: ['name'], right: ['total']})).toEqual({start: ['name'], end: ['total']});
    expect(console.warn).not.toHaveBeenCalled();
  });

  it('reads the deprecated shape without a warning or a throw where there is no process', async () => {
    // A browser bundle whose bundler did not replace `process.env.NODE_ENV`.
    const readInitialPinning = await load();
    vi.stubGlobal('process', undefined);

    expect(readInitialPinning({left: ['name']})).toEqual({start: ['name'], end: []});
    vi.unstubAllGlobals();
    expect(console.warn).not.toHaveBeenCalled();
  });
});
