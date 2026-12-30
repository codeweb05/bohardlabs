import Typography from '@mui/material/Typography';
import {act, render, screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {afterEach, describe, expect, it, vi} from 'vitest';

import type {StatusTone} from '../tone.js';
import {TimelineList, type TimelineListProps} from './TimelineList.js';

interface Entry {
  readonly id: string;
  readonly title: string;
  readonly at: string | null;
  readonly tone?: StatusTone;
}

const DAY = 86_400_000;
const HOUR = 3_600_000;
// Noon UTC today, so an entry an hour earlier is still today however close to midnight the
// suite runs. Noon may lie a few hours ahead; it is the same calendar day either way.
const noon = new Date();
noon.setUTCHours(12, 0, 0, 0);
const iso = (offset: number) => new Date(noon.getTime() - offset).toISOString();

const ENTRIES: Entry[] = [
  {id: '1', title: 'First today', at: iso(0), tone: 'ok'},
  {id: '2', title: 'Second today', at: iso(HOUR)},
  {id: '3', title: 'Yesterday one', at: iso(DAY), tone: 'error'},
  {id: '4', title: 'Last week', at: iso(7 * DAY)},
];

function renderList(props: Partial<TimelineListProps<Entry>> = {}) {
  return render(
    <TimelineList<Entry>
      items={ENTRIES}
      getId={(e) => e.id}
      getTimestamp={(e) => e.at}
      getTone={(e) => e.tone}
      renderItem={(e) => <Typography>{e.title}</Typography>}
      locale="en-US"
      timeZone="UTC"
      {...props}
    />,
  );
}

describe('TimelineList grouping', () => {
  it('puts each day in a group named by its header, as a list of entries', () => {
    renderList();

    const today = screen.getByRole('group', {name: 'Today'});
    expect(
      within(today)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual([expect.stringContaining('First today'), expect.stringContaining('Second today')]);
    expect(within(screen.getByRole('group', {name: 'Yesterday'})).getByText('Yesterday one')).toBeInTheDocument();
    expect(screen.getAllByRole('group')).toHaveLength(3);
  });

  it('takes day headers from formatDayLabel', () => {
    const formatDayLabel = vi.fn((day: {daysAgo: number | null}) => `d-${day.daysAgo}`);
    renderList({formatDayLabel});

    expect(screen.getByRole('group', {name: 'd-0'})).toBeInTheDocument();
    expect(screen.getByRole('group', {name: 'd-1'})).toBeInTheDocument();
    expect(screen.getByRole('group', {name: 'd-7'})).toBeInTheDocument();
  });

  it('puts undated entries under the unknown-day label', () => {
    renderList({items: [{id: 'u', title: 'No time', at: null}], labels: {unknownDay: 'Sans date'}});

    const group = screen.getByRole('group', {name: 'Sans date'});
    expect(within(group).getByText('No time')).toBeInTheDocument();
    expect(within(group).queryByTestId('timeline-time')).not.toBeInTheDocument();
  });
});

describe('TimelineList day rollover', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('moves today to yesterday once midnight passes in the time zone', () => {
    vi.useFakeTimers();
    vi.setSystemTime('2026-03-10T23:57:30Z');
    renderList({items: [{id: 'a', title: 'A', at: '2026-03-10T09:00:00Z'}]});

    act(() => vi.advanceTimersByTime(60_000));
    expect(screen.getByRole('group', {name: 'Today'})).toBeInTheDocument();

    act(() => vi.advanceTimersByTime(120_000));
    expect(screen.getByRole('group', {name: 'Yesterday'})).toBeInTheDocument();
    expect(screen.queryByRole('group', {name: 'Today'})).not.toBeInTheDocument();
  });
});

describe('TimelineList entries', () => {
  it('draws a time column and a tone dot around each entry', () => {
    renderList({formatTime: (d) => `t-${d.getTime() === new Date(ENTRIES[0]?.at ?? '').getTime() ? 'first' : 'x'}`});

    const first = screen.getAllByRole('listitem')[0];
    if (!first) throw new Error('no entries rendered');
    expect(within(first).getByTestId('timeline-time')).toHaveTextContent('t-first');
    expect(within(first).getByTestId('timeline-time')).toHaveAttribute('dateTime', ENTRIES[0]?.at);
    expect(within(first).getByTestId('timeline-tone')).toHaveAttribute('data-tone', 'ok');
    const second = screen.getAllByRole('listitem')[1];
    if (!second) throw new Error('no second entry rendered');
    expect(within(second).getByTestId('timeline-tone')).toHaveAttribute('data-tone', 'neutral');
  });

  it('formats the time in the locale by default', () => {
    renderList({items: [{id: 'a', title: 'A', at: '2026-03-10T14:05:00Z'}], locale: 'en-GB'});
    expect(screen.getByText('14:05')).toBeInTheDocument();
  });

  it.each([null, ''])('falls back to the browser locale and time zone for %j', (unset) => {
    renderList({locale: unset, timeZone: unset});
    expect(screen.getAllByRole('listitem')).toHaveLength(ENTRIES.length);
  });

  it('draws every dot neutral without getTone', () => {
    renderList({getTone: undefined});
    for (const li of screen.getAllByRole('listitem')) {
      expect(within(li).getByTestId('timeline-tone')).toHaveAttribute('data-tone', 'neutral');
    }
  });

  it('passes the entry state to renderItem', () => {
    const renderItem = vi.fn((e: Entry) => <Typography>{e.title}</Typography>);
    renderList({renderItem, selectedId: '3'});

    expect(renderItem).toHaveBeenCalledWith(ENTRIES[2], expect.objectContaining({selected: true, expanded: false}));
    expect(renderItem).toHaveBeenCalledWith(ENTRIES[0], expect.objectContaining({selected: false}));
  });
});

describe('TimelineList detail', () => {
  it('expands an entry in place with an aria-expanded toggle', async () => {
    renderList({renderDetail: (e) => <Typography>Detail of {e.title}</Typography>});

    const [toggle] = screen.getAllByRole('button', {name: 'Show details'});
    if (!toggle) throw new Error('no toggle');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Detail of First today')).not.toBeInTheDocument();

    await userEvent.click(toggle);

    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(toggle).toHaveAccessibleName('Hide details');
    const detail = screen.getByText('Detail of First today');
    expect(toggle).toHaveAttribute('aria-controls', detail.parentElement?.id);
  });

  it('collapses again from the keyboard', async () => {
    renderList({
      renderDetail: (e) => <Typography>Detail of {e.title}</Typography>,
      labels: {showDetails: 'Open', hideDetails: 'Close'},
    });

    const [toggle] = screen.getAllByRole('button', {name: 'Open'});
    if (!toggle) throw new Error('no toggle');
    toggle.focus();
    await userEvent.keyboard('{Enter}');
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await userEvent.keyboard(' ');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).not.toHaveAttribute('aria-controls');
  });

  it('points at one detail element when the id has a space, and describes the toggle by its entry', async () => {
    renderList({
      items: [{id: 'device 7', title: 'Seven', at: iso(0)}],
      renderDetail: () => <Typography>detail</Typography>,
    });

    const toggle = screen.getByRole('button', {name: 'Show details'});
    expect(toggle).toHaveAccessibleDescription('Seven');
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-controls', screen.getByText('detail').parentElement?.id);
    expect(toggle).toHaveAttribute('aria-controls', expect.not.stringMatching(/\s/));
  });

  it('keeps the default name for a label passed as undefined', () => {
    renderList({renderDetail: () => 'detail', labels: {showDetails: undefined}});
    expect(screen.getAllByRole('button', {name: 'Show details'})).toHaveLength(ENTRIES.length);
  });

  it('offers no toggle for an entry hasDetail rules out', () => {
    renderList({renderDetail: () => 'detail', hasDetail: (e) => e.id === '3'});
    expect(screen.getAllByRole('button', {name: 'Show details'})).toHaveLength(1);
  });

  it('offers no toggle without renderDetail', () => {
    renderList();
    expect(screen.queryByRole('button', {name: 'Show details'})).not.toBeInTheDocument();
  });
});

describe('TimelineList selection', () => {
  it('makes each entry a button that reports itself, marking the selected one', async () => {
    const onSelect = vi.fn();
    renderList({onSelect, selectedId: '2'});

    const selected = screen.getByRole('button', {name: 'Second today'});
    expect(selected).toHaveAttribute('aria-current', 'true');
    expect(screen.getByRole('button', {name: 'First today'})).not.toHaveAttribute('aria-current');

    await userEvent.click(screen.getByRole('button', {name: 'Yesterday one'}));
    expect(onSelect).toHaveBeenCalledWith(ENTRIES[2]);
  });

  it('marks the selected entry without onSelect too', () => {
    renderList({selectedId: '2'});
    const current = screen.getAllByRole('listitem').filter((li) => li.getAttribute('aria-current') === 'true');
    expect(current).toHaveLength(1);
    expect(current[0]).toHaveTextContent('Second today');
  });

  it('selects from the keyboard', async () => {
    const onSelect = vi.fn();
    renderList({onSelect});

    screen.getByRole('button', {name: 'Last week'}).focus();
    await userEvent.keyboard('{Enter}');
    expect(onSelect).toHaveBeenCalledWith(ENTRIES[3]);
  });
});

describe('TimelineList paging', () => {
  it('shows older entries on request', async () => {
    const onLoadMore = vi.fn();
    renderList({hasMore: true, onLoadMore, labels: {showOlder: 'Earlier'}});

    await userEvent.click(screen.getByRole('button', {name: 'Earlier'}));
    expect(onLoadMore).toHaveBeenCalledTimes(1);
    expect(onLoadMore).toHaveBeenCalledWith();
  });

  it('still offers older entries under an empty page', async () => {
    const onLoadMore = vi.fn();
    renderList({items: [], hasMore: true, onLoadMore});

    expect(screen.getByText('Nothing to show yet')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', {name: 'Show older'}));
    expect(onLoadMore).toHaveBeenCalledTimes(1);
  });

  it('tolerates hasMore without onLoadMore', async () => {
    renderList({hasMore: true});
    await userEvent.click(screen.getByRole('button', {name: 'Show older'}));
    expect(screen.getByText('First today')).toBeInTheDocument();
  });

  it('cannot be pressed again while the next page loads', () => {
    renderList({hasMore: true, loadingMore: true, onLoadMore: vi.fn()});
    expect(screen.getByRole('button', {name: /Show older/})).toBeDisabled();
  });

  it('has no paging button once there is nothing older', () => {
    renderList({hasMore: false});
    expect(screen.queryByRole('button', {name: 'Show older'})).not.toBeInTheDocument();
  });
});

describe('TimelineList states', () => {
  it.each([[[]], [null], [undefined]])('shows the empty state for %j', (items) => {
    renderList({items});
    expect(screen.getByText('Nothing to show yet')).toBeInTheDocument();
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
  });

  it('shows the loading state while the first page loads', () => {
    renderList({items: [], loading: true, labels: {loading: 'Fetching'}});
    expect(screen.getByRole('status', {name: 'Fetching'})).toBeInTheDocument();
  });

  it('keeps the entries on screen while a refetch loads', () => {
    renderList({loading: true});
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByText('First today')).toBeInTheDocument();
  });

  it('shows the error in place of an empty list, with retry', async () => {
    const onRetry = vi.fn();
    renderList({items: [], error: new Error('boom'), onRetry});

    expect(screen.getByText('This list could not be loaded.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', {name: 'Try again'}));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(onRetry).toHaveBeenCalledWith();
  });

  it('offers no retry without onRetry', () => {
    renderList({items: [], error: true});
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.queryByRole('button', {name: 'Try again'})).not.toBeInTheDocument();
  });

  it('shows the error under the entries when a later page fails', () => {
    renderList({error: 'page 2 failed', hasMore: true});
    expect(screen.getByText('First today')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });

  it('uses the slots in place of the default views', () => {
    const error = new Error('boom');
    const slots = {
      empty: () => <p>custom empty</p>,
      loading: () => <p>custom loading</p>,
      error: ({error: e}: {error: unknown}) => <p>custom {e instanceof Error ? e.message : ''}</p>,
    };

    const {rerender} = renderList({items: [], slots});
    expect(screen.getByText('custom empty')).toBeInTheDocument();

    rerender(
      <TimelineList<Entry>
        items={[]}
        loading
        slots={slots}
        getId={(e) => e.id}
        getTimestamp={(e) => e.at}
        renderItem={() => null}
      />,
    );
    expect(screen.getByText('custom loading')).toBeInTheDocument();

    rerender(
      <TimelineList<Entry>
        items={[]}
        error={error}
        slots={slots}
        getId={(e) => e.id}
        getTimestamp={(e) => e.at}
        renderItem={() => null}
      />,
    );
    expect(screen.getByText('custom boom')).toBeInTheDocument();
  });
});
