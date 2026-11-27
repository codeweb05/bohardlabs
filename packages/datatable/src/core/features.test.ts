import {describe, expect, it} from 'vitest';

import {dataTableFeatures} from './features';

// Every filter and sort name react-table 8 resolved without registration. A 1.x column that
// names one of these as a string, or relies on the automatic choice, must keep working.
const V8_FILTER_FNS = [
  'includesString',
  'includesStringSensitive',
  'equalsString',
  'arrIncludes',
  'arrIncludesSome',
  'arrIncludesAll',
  'equals',
  'weakEquals',
  'inNumberRange',
] as const;

const V8_SORT_FNS = [
  'alphanumeric',
  'alphanumericCaseSensitive',
  'text',
  'textCaseSensitive',
  'datetime',
  'basic',
] as const;

describe('dataTableFeatures', () => {
  it.each(V8_FILTER_FNS)('registers the %s filter function react-table 8 resolved', (name) => {
    expect(dataTableFeatures.filterFns[name]).toBeTypeOf('function');
  });

  it('registers inDateRange, the automatic choice for a date column', () => {
    expect(dataTableFeatures.filterFns.inDateRange).toBeTypeOf('function');
  });

  it.each(V8_SORT_FNS)('registers the %s sort function react-table 8 resolved', (name) => {
    expect(dataTableFeatures.sortFns[name]).toBeTypeOf('function');
  });

  it('registers resizing with sizing, and global filtering with column filtering', () => {
    expect(dataTableFeatures.columnResizingFeature).toBeDefined();
    expect(dataTableFeatures.columnSizingFeature).toBeDefined();
    expect(dataTableFeatures.globalFilteringFeature).toBeDefined();
    expect(dataTableFeatures.columnFilteringFeature).toBeDefined();
  });
});
