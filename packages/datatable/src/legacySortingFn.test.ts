import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

import type {DataTableColumnDef} from './types';

interface Row {
  readonly id: string;
  readonly name: string;
  readonly [key: string]: unknown;
}

// A fresh module per test: the warnings are once per column per page load, held in module state.
async function load() {
  vi.resetModules();
  const {readSortingFn} = await import('./legacySortingFn');
  return (column: DataTableColumnDef<Row>) => readSortingFn(column);
}

const name: DataTableColumnDef<Row> = {id: 'name', accessorKey: 'name', header: 'Name'};

describe('readSortingFn', () => {
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('leaves a column without sortingFn as it is, without a warning', async () => {
    const readSortingFn = await load();

    expect(readSortingFn({...name, sortFn: 'text'})).toEqual({...name, sortFn: 'text'});
    expect(console.warn).not.toHaveBeenCalled();
  });

  it('reads sortingFn as sortFn and warns once per column in development', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    const readSortingFn = await load();

    expect(readSortingFn({...name, sortingFn: 'basic'})).toEqual({...name, sortFn: 'basic'});
    readSortingFn({...name, sortingFn: 'basic'});
    readSortingFn({...name, id: 'other', sortingFn: 'basic'});

    expect(console.warn).toHaveBeenCalledTimes(2);
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('column "name" sets sortingFn'));
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('column "other" sets sortingFn'));
  });

  it('keeps sortFn when both are set', async () => {
    const readSortingFn = await load();

    expect(readSortingFn({...name, sortFn: 'alphanumeric', sortingFn: 'basic'})).toEqual({
      ...name,
      sortFn: 'alphanumeric',
    });
  });

  it('reads sortingFn without a warning in production', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const readSortingFn = await load();

    expect(readSortingFn({...name, sortingFn: 'basic'})).toEqual({...name, sortFn: 'basic'});
    expect(console.warn).not.toHaveBeenCalled();
  });
});
