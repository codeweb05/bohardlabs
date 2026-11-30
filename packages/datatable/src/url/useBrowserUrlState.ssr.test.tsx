// @vitest-environment node
/**
 * A server render has no `window`. Importing the adapter, or the package root, and rendering
 * a table that uses it must not reach for one.
 */
import {renderToString} from 'react-dom/server';
import {describe, expect, it} from 'vitest';

import {DataTable} from '../DataTable';
import type {DataTableColumnDef} from '../types';
import {useBrowserUrlState} from './useBrowserUrlState';

interface Role {
  readonly id: string;
  readonly name: string;
  readonly [key: string]: unknown;
}

const columns: DataTableColumnDef<Role>[] = [
  {id: 'name', accessorKey: 'name', header: 'Name', filterConfig: {type: 'text'}},
];

function Page() {
  const urlState = useBrowserUrlState();
  return (
    <>
      <output>{`url:${urlState.read().toString()}`}</output>
      <DataTable columns={columns} data={[{id: '1', name: 'Admin'}]} urlState={urlState} ariaLabel="Roles" />
    </>
  );
}

describe('useBrowserUrlState on the server', () => {
  it('importing the module touches no browser global', async () => {
    expect(typeof window).toBe('undefined');
    const root = await import('../index');
    expect(root.useBrowserUrlState).toBe(useBrowserUrlState);
  });

  it('renders on the server without touching window', () => {
    const view = renderToString(<Page />);
    expect(view).toContain('url:<');
    expect(view).toContain('Admin');
  });
});
