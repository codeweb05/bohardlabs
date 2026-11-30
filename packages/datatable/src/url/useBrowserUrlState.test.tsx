import {act, renderHook, screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {hydrateRoot} from 'react-dom/client';
import {renderToString} from 'react-dom/server';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

import {DataTable} from '../DataTable';
import {render} from '../test/test-utils';
import type {DataTableColumnDef, DataTableUrlState} from '../types';
import {useBrowserUrlState} from './useBrowserUrlState';

interface Order {
  readonly id: string;
  readonly customer: string;
  readonly status: string;
  readonly [key: string]: unknown;
}

const orders: Order[] = Array.from({length: 6}, (_unused, index) => ({
  id: `order-${index + 1}`,
  customer: `Customer ${index + 1}`,
  status: index % 2 === 0 ? 'OPEN' : 'REOPENED',
}));

const columns: DataTableColumnDef<Order>[] = [
  {id: 'customer', accessorKey: 'customer', header: 'Customer'},
  {
    id: 'status',
    accessorKey: 'status',
    header: 'Status',
    filterConfig: {
      type: 'select',
      options: [
        {value: 'OPEN', label: 'Open'},
        {value: 'REOPENED', label: 'Reopened'},
      ],
    },
  },
];

function Orders() {
  const urlState = useBrowserUrlState();
  return <DataTable columns={columns} data={orders} urlState={urlState} ariaLabel="Orders" />;
}

beforeEach(() => {
  window.history.replaceState(null, '', '/orders');
});

afterEach(() => {
  window.history.replaceState(null, '', '/');
});

describe('useBrowserUrlState', () => {
  it('reads window.location.search', () => {
    window.history.replaceState(null, '', '/orders?status=OPEN&ref=nav');
    const {result} = renderHook(() => useBrowserUrlState());
    expect(result.current.read().toString()).toBe('status=OPEN&ref=nav');
  });

  it('pushes a new entry, keeping path, hash and history.state', () => {
    window.history.replaceState({router: 'key-1'}, '', '/orders?ref=nav#top');
    const {result} = renderHook(() => useBrowserUrlState());
    const length = window.history.length;

    result.current.write(new URLSearchParams('ref=nav&page=2'), {replace: false});

    expect(window.history).toHaveLength(length + 1);
    expect(`${window.location.pathname}${window.location.search}${window.location.hash}`).toBe(
      '/orders?ref=nav&page=2#top',
    );
    expect(window.history.state).toEqual({router: 'key-1'});
  });

  it('replaces without a new entry', () => {
    const {result} = renderHook(() => useBrowserUrlState());
    const length = window.history.length;

    result.current.write(new URLSearchParams('q=late'), {replace: true});
    expect(window.history).toHaveLength(length);
    expect(window.location.search).toBe('?q=late');

    result.current.write(new URLSearchParams(), {replace: true});
    expect(`${window.location.pathname}${window.location.search}`).toBe('/orders');
  });

  it('notifies subscribers on popstate and stops after unsubscribe', () => {
    const {result} = renderHook(() => useBrowserUrlState());
    const listener = vi.fn();
    const unsubscribe = result.current.subscribe?.(listener);

    window.dispatchEvent(new PopStateEvent('popstate'));
    expect(listener).toHaveBeenCalledTimes(1);

    unsubscribe?.();
    window.dispatchEvent(new PopStateEvent('popstate'));
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('does not notify for its own pushState or replaceState', () => {
    const {result} = renderHook(() => useBrowserUrlState());
    const listener = vi.fn();
    result.current.subscribe?.(listener);

    result.current.write(new URLSearchParams('page=2'), {replace: false});
    result.current.write(new URLSearchParams('page=3'), {replace: true});

    expect(listener).not.toHaveBeenCalled();
  });

  it('gives a server render an adapter that reads nothing and writes nothing', () => {
    window.history.replaceState(null, '', '/orders?status=OPEN');
    const seen = vi.fn<(adapter: DataTableUrlState) => void>();
    function Probe() {
      seen(useBrowserUrlState());
      return null;
    }
    renderToString(<Probe />);
    const [adapter] = seen.mock.calls[0] ?? [];
    const length = window.history.length;

    adapter?.write(new URLSearchParams('page=2'), {replace: false});

    expect(adapter?.read().toString()).toBe('');
    expect(window.history).toHaveLength(length);
    expect(window.location.search).toBe('?status=OPEN');
  });

  it('keeps one adapter across renders', () => {
    const {result, rerender} = renderHook(() => useBrowserUrlState());
    const first = result.current;
    rerender();
    expect(result.current).toBe(first);
  });

  it('back after a filter change restores the previous rows', async () => {
    const user = userEvent.setup();
    render(<Orders />);
    expect(screen.getByText('Customer 2')).toBeInTheDocument();

    await user.click(screen.getByRole('button', {name: /^Filters/}));
    const drawer = await screen.findByRole('dialog');
    await user.click(within(drawer).getByRole('combobox', {name: 'Status'}));
    await user.click(await screen.findByRole('option', {name: 'Open'}));
    await waitFor(() => expect(window.location.search).toBe('?status=OPEN'));
    await waitFor(() => expect(screen.queryByText('Customer 2')).not.toBeInTheDocument());

    act(() => {
      window.history.back();
    });

    await waitFor(() => expect(window.location.search).toBe(''));
    expect(await screen.findByText('Customer 2')).toBeInTheDocument();
  });

  it('applies the URL after hydration', async () => {
    window.history.replaceState(null, '', '/orders?status=REOPENED');
    // The server has no URL, so its markup shows every row.
    const container = document.createElement('div');
    container.innerHTML = renderToString(<Orders />);
    document.body.append(container);
    expect(within(container).getByText('Customer 1')).toBeInTheDocument();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const root = await act(async () => hydrateRoot(container, <Orders />));

    await waitFor(() => expect(within(container).queryByText('Customer 1')).not.toBeInTheDocument());
    expect(within(container).getByText('Customer 2')).toBeInTheDocument();
    expect(window.location.search).toBe('?status=REOPENED');
    act(() => root.unmount());
    container.remove();
  });
});
