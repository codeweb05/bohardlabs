/**
 * The entry points are the contract a consumer codes against, so this list is pinned:
 * a rename or an accidentally dropped export fails here instead of breaking someone
 * else's project after a release.
 *
 * Types are absent on purpose. They are erased at runtime, so a test cannot see them, and
 * `pnpm typecheck` already fails on a type export that stops resolving.
 */
import {readFileSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

import type {CellContext, ReactTable} from '@tanstack/react-table';
import type {ReactNode} from 'react';
import {describe, expect, expectTypeOf, it} from 'vitest';

import * as dataTable from './index';
import type {
  CustomFilterProps,
  DataTableColumnDef,
  DataTableFeatures,
  DataTableProps,
  DataTableUrlState,
  DataTableViewStore,
  ParsedTableSearch,
  RowAction,
  RowActionContext,
  RowData,
  SavedView,
  SavedViewState,
  TableSearchOptions,
} from './index';
import * as server from './server';

/** Every runtime export of the main entry, alphabetical. Add to this list only with intent. */
const PUBLIC_API = [
  'ConfirmDialog',
  'DEFAULT_HEADER_CASE',
  'DEFAULT_LABELS',
  'DEFAULT_PAGE_SIZE',
  'DEFAULT_PAGE_SIZE_OPTIONS',
  'DEFAULT_STORAGE_PREFIX',
  'DENSITY_CONFIG',
  'DataTable',
  'VIRTUALIZATION_THRESHOLD',
  'clearTableStorage',
  'getInitialServerState',
  'getSavedViewsStorageKey',
  'getTableStateStorageKey',
  'getViewsStorageKey',
  'parseTableSearch',
  'serializeTableSearch',
  'useBrowserUrlState',
  'useDataTable',
  'useDataTableContext',
  'useInlineEdit',
  'useTableCore',
  'useTableDensity',
  'useTableEditing',
  'useTableEditingContext',
  'useTableMobile',
  'useTableServerState',
  'useTableUI',
] as const;

/**
 * The React Query-backed subpath. One hook, kept separate so the peer stays optional and
 * so nothing on the main entry can import it by accident.
 */
const SERVER_API = ['useServerSidePagination'] as const;

describe('public API', () => {
  it('exports exactly the documented main surface', () => {
    expect(Object.keys(dataTable).sort()).toEqual([...PUBLIC_API]);
  });

  it('exports exactly the documented server surface', () => {
    expect(Object.keys(server).sort()).toEqual([...SERVER_API]);
  });

  it('exports nothing that is undefined at runtime', () => {
    // A circular import between the barrel and a module it re-exports resolves to
    // undefined rather than throwing, and only shows up when a consumer renders it.
    // `Object.entries<unknown>` on purpose: the inferred value type says nothing can be
    // undefined, which is exactly the assumption this test exists to check.
    const undefinedExports = [...Object.entries<unknown>(dataTable), ...Object.entries<unknown>(server)]
      .filter(([, value]) => value === undefined)
      .map(([name]) => name);

    expect(undefinedExports).toEqual([]);
  });

  it('does not leak internal components', () => {
    for (const internal of ['ResizeHandle', 'TableHeader', 'TableRow', 'DateFilter', 'ExportMenu', 'BulkActions']) {
      expect(dataTable).not.toHaveProperty(internal);
    }
  });
});

/**
 * The types a consumer writes renderers and columns against. These are checked by
 * `pnpm typecheck`, not at runtime, and pin the react-table 9 shapes the 2.0 surface promises.
 */
describe('public types', () => {
  type Row = {id: number; name: string};

  it('takes a named sort function as `sortFn`, and as the deprecated `sortingFn` until 3.0', () => {
    expectTypeOf({id: 'name', accessorKey: 'name', header: 'Name', sortFn: 'alphanumeric'} as const).toExtend<
      DataTableColumnDef<Row>
    >();
    expectTypeOf<DataTableColumnDef<Row>['sortingFn']>().toEqualTypeOf<DataTableColumnDef<Row>['sortFn']>();
  });

  it('types a cell renderer with the exported feature set', () => {
    const cell = (ctx: CellContext<DataTableFeatures, Row, string>): ReactNode => ctx.getValue();
    expectTypeOf(cell).toExtend<NonNullable<DataTableColumnDef<Row, string>['cell']>>();
  });

  it('hands custom cells a table typed with the exported feature set', () => {
    expectTypeOf<ReturnType<typeof dataTable.useTableCore<RowData>>['table']>().toEqualTypeOf<
      ReactTable<DataTableFeatures, RowData>
    >();
  });

  it('takes a shared filter renderer only when it is generic over the row type', () => {
    // react-table 9 columns are invariant in the row type, so a renderer typed against
    // `CustomFilterProps<RowData>` no longer fits a typed column, as it did in 1.x.
    type RenderFilter = NonNullable<NonNullable<DataTableColumnDef<Row>['filterConfig']>['renderFilter']>;
    const generic = <T extends RowData>(props: CustomFilterProps<T>): ReactNode => props.column.id;
    const untyped = (props: CustomFilterProps): ReactNode => props.column.id;

    expectTypeOf(generic).toExtend<RenderFilter>();
    expectTypeOf(untyped).not.toExtend<RenderFilter>();
  });

  it('takes a named aggregationFn and an aggregatedCell for a grouped table', () => {
    const aggregatedCell = (ctx: CellContext<DataTableFeatures, Row, number>): ReactNode => ctx.getValue();
    expectTypeOf({id: 'id', accessorKey: 'id', header: 'Id', aggregationFn: 'sum', aggregatedCell} as const).toExtend<
      DataTableColumnDef<Row, number>
    >();
    expectTypeOf<'total'>().not.toExtend<NonNullable<DataTableColumnDef<Row>['aggregationFn']>>();
  });

  it('takes a URL adapter whose subscribe is optional, and the codec types its options and result', () => {
    expectTypeOf<DataTableProps<Row>['urlState']>().toEqualTypeOf<DataTableUrlState | undefined>();
    expectTypeOf({read: () => new URLSearchParams(), write: () => undefined}).toExtend<DataTableUrlState>();
    expectTypeOf(dataTable.parseTableSearch<Row>)
      .parameter(1)
      .toEqualTypeOf<TableSearchOptions<Row>>();
    expectTypeOf(dataTable.parseTableSearch<Row>).returns.toEqualTypeOf<ParsedTableSearch>();
    expectTypeOf(dataTable.serializeTableSearch<Row>).returns.toEqualTypeOf<URLSearchParams>();
  });

  it('takes a view store, whose views hold plain state', () => {
    expectTypeOf<DataTableProps<Row>['views']>().toEqualTypeOf<boolean | undefined>();
    expectTypeOf<DataTableProps<Row>['viewStore']>().toEqualTypeOf<DataTableViewStore | undefined>();
    expectTypeOf<DataTableViewStore['save']>().returns.toEqualTypeOf<Promise<SavedView>>();
    expectTypeOf<SavedView['state']>().toEqualTypeOf<SavedViewState>();
    expectTypeOf(dataTable.getInitialServerState).parameter(2).toExtend<{readonly views?: boolean} | undefined>();
  });

  it('takes a row detail renderer, position and title', () => {
    expectTypeOf<DataTableProps<Row>['renderRowDetail']>().toEqualTypeOf<((row: Row) => ReactNode) | undefined>();
    expectTypeOf<DataTableProps<Row>['rowDetailPosition']>().toEqualTypeOf<'right' | 'bottom' | undefined>();
    expectTypeOf<DataTableProps<Row>['rowDetailTitle']>().toEqualTypeOf<((row: Row) => ReactNode) | undefined>();
  });

  it('hands a row action a context that opens the detail panel, and still takes a one-argument handler', () => {
    expectTypeOf<RowAction<Row>['onClick']>().parameter(1).toEqualTypeOf<RowActionContext>();
    expectTypeOf<RowActionContext['openRowDetail']>().toEqualTypeOf<() => void>();
    const oneArgument: RowAction<Row> = {
      id: 'edit',
      label: 'Edit',
      onClick: (row: Row) => {
        expectTypeOf(row).toEqualTypeOf<Row>();
      },
    };
    expectTypeOf(oneArgument.onClick).toBeFunction();
  });
});

/**
 * Walks the relative-import graph from an entry file and returns every bare specifier it
 * reaches. Crude by design: a regex over source text, no bundler, no resolution of
 * conditional exports. It only has to answer one question, which is whether a package name
 * appears anywhere in the graph at all.
 */
function bareImportsFrom(entry: string): Set<string> {
  const here = dirname(fileURLToPath(import.meta.url));
  const seen = new Set<string>();
  const bare = new Set<string>();
  const queue = [resolve(here, entry)];

  while (queue.length > 0) {
    const file = queue.pop();
    if (!file || seen.has(file)) continue;
    seen.add(file);

    // Try the extensions this package actually uses, plus the directory's index.
    const candidates = [file, `${file}.ts`, `${file}.tsx`, `${file}/index.ts`, `${file}/index.tsx`];
    const found = candidates.find((candidate) => {
      try {
        readFileSync(candidate);
        return true;
      } catch {
        return false;
      }
    });
    if (!found || (!found.endsWith('.ts') && !found.endsWith('.tsx'))) continue;

    const source = readFileSync(found, 'utf8');
    for (const match of source.matchAll(/from\s+'([^']+)'|import\('([^']+)'\)/g)) {
      const specifier = match[1] ?? match[2];
      if (specifier.startsWith('.')) {
        queue.push(resolve(dirname(found), specifier));
      } else {
        bare.add(specifier);
      }
    }
  }

  return bare;
}

describe('peer isolation', () => {
  /**
   * The reason this test exists: React Query is an optional peer, so an app that never
   * installs it must still be able to `import {DataTable} from '@vt-labs/datatable'`. One
   * stray import anywhere in the graph turns that into a resolution failure at build time
   * for someone else, and nothing else in the suite would notice.
   */
  it('never reaches React Query from the main entry', () => {
    expect([...bareImportsFrom('./index.ts')]).not.toContain('@tanstack/react-query');
  });

  /**
   * URL state goes through an adapter the consumer passes, so the table works under any
   * router or none. An import of one would force it on every consumer.
   */
  it('reaches no router from the main entry', () => {
    const routers = [...bareImportsFrom('./index.ts')].filter((specifier) => /router/i.test(specifier));
    expect(routers).toEqual([]);
  });

  it('does reach it from the server entry, which is the point of the split', () => {
    expect([...bareImportsFrom('./server.ts')]).toContain('@tanstack/react-query');
  });

  /**
   * `write-excel-file` is the other optional peer. It may only be reached through the
   * dynamic import in the export path, so nothing loads until a user clicks XLSX and an
   * app that never installed it still builds. A type-only import is fine: it is erased.
   */
  it('only reaches write-excel-file through a dynamic import', () => {
    const excel = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), 'export/excel.ts'), 'utf8');
    expect(excel).not.toMatch(/^import (?!type )[^;]*write-excel-file/m);
    expect(excel).toMatch(/await import\('write-excel-file/);
  });
});
