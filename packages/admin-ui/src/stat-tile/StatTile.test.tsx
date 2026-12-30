import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import {StatTile} from './StatTile.js';
import {StatTileRow} from './StatTileRow.js';

describe('StatTile', () => {
  it('shows the label, value and secondary line as static text', () => {
    render(<StatTile label="Open" value={12} secondary="3 since Monday" />);

    expect(screen.getByText('Open')).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();
    expect(screen.getByText('3 since Monday')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('defaults to the neutral tone and carries the one it is given', () => {
    const {rerender} = render(<StatTile label="Open" value={1} />);
    expect(screen.getByTestId('stat-tile')).toHaveAttribute('data-tone', 'neutral');

    rerender(<StatTile label="Open" value={1} tone="error" />);
    expect(screen.getByTestId('stat-tile')).toHaveAttribute('data-tone', 'error');
  });

  it('is a toggle button when clickable, pressed while selected', async () => {
    const onClick = vi.fn();
    const {rerender} = render(<StatTile label="Late" value={2} onClick={onClick} />);

    const tile = screen.getByRole('button', {name: /Late/});
    expect(tile).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(tile);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onClick).toHaveBeenCalledWith();

    rerender(<StatTile label="Late" value={2} onClick={onClick} selected />);
    expect(screen.getByRole('button', {name: /Late/})).toHaveAttribute('aria-pressed', 'true');
  });

  it('can be pressed from the keyboard', async () => {
    const onClick = vi.fn();
    render(<StatTile label="Late" value={2} onClick={onClick} />);

    await userEvent.tab();
    await userEvent.keyboard('{Enter}');
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('marks a static tile as selected without making it a button', () => {
    render(<StatTile label="Open" value={1} selected />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('renders a button action outside the clickable body', async () => {
    const onTile = vi.fn();
    const onAction = vi.fn();
    render(<StatTile label="Late" value={2} onClick={onTile} action={{label: 'Review', onClick: onAction}} />);

    await userEvent.click(screen.getByRole('button', {name: 'Review'}));
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(onAction).toHaveBeenCalledWith();
    expect(onTile).not.toHaveBeenCalled();
    expect(screen.getByRole('button', {name: /Late/})).not.toContainElement(
      screen.getByRole('button', {name: 'Review'}),
    );
  });

  it('renders an href action as a link', () => {
    render(<StatTile label="Late" value={2} action={{label: 'See all', href: '/late'}} />);
    expect(screen.getByRole('link', {name: 'See all'})).toHaveAttribute('href', '/late');
  });

  it('reports a click on a link action', async () => {
    const onAction = vi.fn();
    render(<StatTile label="Late" value={2} action={{label: 'See all', href: '#late', onClick: onAction}} />);
    await userEvent.click(screen.getByRole('link', {name: 'See all'}));
    expect(onAction).toHaveBeenCalledWith();
  });

  it.each([{label: 'Go'}, {label: 'Go', href: '#go'}])(
    'tolerates a click on an action without onClick: %j',
    async (action) => {
      render(<StatTile label="Late" value={2} action={action} />);
      await userEvent.click(screen.getByText('Go'));
      expect(screen.getByText('Go')).toBeInTheDocument();
    },
  );

  it('hides the value and secondary line while loading, and says it is busy', () => {
    render(<StatTile label="Open" value={12} secondary="since Monday" loading />);

    expect(screen.getByText('Open')).toBeInTheDocument();
    expect(screen.queryByText('12')).not.toBeInTheDocument();
    expect(screen.queryByText('since Monday')).not.toBeInTheDocument();
    expect(screen.getByTestId('stat-tile')).toHaveAttribute('aria-busy', 'true');
  });

  it('is not busy when not loading', () => {
    render(<StatTile label="Open" value={12} />);
    expect(screen.getByTestId('stat-tile')).not.toHaveAttribute('aria-busy');
  });
});

describe('StatTileRow', () => {
  it('is a named group when given a label', () => {
    render(
      <StatTileRow label="Summary">
        <StatTile label="Open" value={1} />
      </StatTileRow>,
    );
    expect(screen.getByRole('group', {name: 'Summary'})).toContainElement(screen.getByText('Open'));
  });

  it('is a plain container without one', () => {
    render(
      <StatTileRow minTileWidth={240}>
        <StatTile label="Open" value={1} />
      </StatTileRow>,
    );
    expect(screen.queryByRole('group')).not.toBeInTheDocument();
    expect(screen.getByText('Open')).toBeInTheDocument();
  });
});
