import Box from '@mui/material/Box';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import type {Meta, StoryObj} from '@storybook/react-vite';
import {useState} from 'react';
import {expect, fn, userEvent, waitFor, within} from 'storybook/test';

import type {StatusTone} from '../tone.js';
import {TimelineList} from './TimelineList.js';

interface LogEntry {
  readonly id: string;
  readonly at: string;
  readonly kind: string;
  readonly title: string;
  readonly tone: StatusTone;
}

interface Change {
  readonly field: string;
  readonly from: string;
  readonly to: string;
}

interface HistoryEntry {
  readonly id: string;
  readonly at: string;
  readonly actor: string;
  readonly summary: string;
  readonly changes: readonly Change[];
}

const HOUR = 3_600_000;

// Noon UTC today, so the sample entries fall on today, yesterday and earlier whatever the
// time the story runs. The stories pin `timeZone` to UTC to match.
const NOON = new Date();
NOON.setUTCHours(12, 0, 0, 0);
const at = (hoursAgo: number) => new Date(NOON.getTime() - hoursAgo * HOUR).toISOString();

const KINDS: readonly {readonly kind: string; readonly title: string; readonly tone: StatusTone}[] = [
  {kind: 'Update', title: 'Software updated to 2.4.1', tone: 'info'},
  {kind: 'Check', title: 'Self-check passed', tone: 'ok'},
  {kind: 'Reminder', title: 'Scheduled reminder sent', tone: 'neutral'},
  {kind: 'Message', title: 'Message delivered', tone: 'ok'},
  {kind: 'Report', title: 'Status report: storage 82% full', tone: 'warn'},
  {kind: 'Gap', title: 'No contact for 3 hours', tone: 'error'},
];

/** Thirty entries, three to five hours apart, newest first. */
const LOG: readonly LogEntry[] = Array.from({length: 30}, (_, index): LogEntry => ({
  id: `log-${index + 1}`,
  at: at(index * 4 + (index % 2)),
  ...KINDS[index % KINDS.length],
}));

const PAGE_SIZE = 10;

const HISTORY: readonly HistoryEntry[] = [
  {
    id: 'h-1',
    at: at(1),
    actor: 'A. Rivera',
    summary: 'Edited the contact details',
    changes: [
      {field: 'Phone', from: '+1 555 0100', to: '+1 555 0199'},
      {field: 'Email', from: 'old@example.com', to: 'new@example.com'},
    ],
  },
  {id: 'h-2', at: at(5), actor: 'System', summary: 'Signed in', changes: []},
  {
    id: 'h-3',
    at: at(26),
    actor: 'J. Chen',
    summary: 'Changed the role',
    changes: [{field: 'Role', from: 'Viewer', to: 'Editor'}],
  },
  {
    id: 'h-4',
    at: at(80),
    actor: 'A. Rivera',
    summary: 'Created the account',
    changes: [{field: 'Status', from: '(none)', to: 'Active'}],
  },
];

function LogItem({entry}: {readonly entry: LogEntry}) {
  return (
    <>
      <Typography variant="body2">{entry.title}</Typography>
      <Typography variant="caption" sx={{color: 'text.secondary'}}>
        {entry.kind}
      </Typography>
    </>
  );
}

function showcase(...props: readonly string[]) {
  return {
    controls: {include: [...props]},
    docs: {controls: {include: [...props]}},
  };
}

const meta = {
  title: 'AdminUI/TimelineList',
  component: TimelineList<LogEntry>,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component: [
          'A day-grouped, cursor-paged list of timestamped entries. Each day sits under its own',
          'header and is a group named by it. The list draws the time column and a tone dot; the',
          'host draws each entry. Entries can expand in place, be selected for a side card, and',
          'page backwards with a "Show older" button the host drives. Every visible word is a prop.',
        ].join(' '),
      },
    },
  },
  args: {
    items: LOG.slice(0, PAGE_SIZE),
    getId: (entry) => entry.id,
    getTimestamp: (entry) => entry.at,
    getTone: (entry) => entry.tone,
    renderItem: (entry) => <LogItem entry={entry} />,
    locale: 'en-US',
    timeZone: 'UTC',
  },
  decorators: [
    (Story) => (
      <Box sx={{maxWidth: 640}}>
        <Story />
      </Box>
    ),
  ],
} satisfies Meta<typeof TimelineList<LogEntry>>;

export default meta;
type Story = StoryObj<typeof meta>;

/** One page of an event log, grouped by day. The default headers say today and yesterday through `Intl`. */
export const Default: Story = {
  parameters: showcase('locale', 'timeZone', 'hasMore', 'loadingMore', 'loading'),
  play: async ({canvasElement}) => {
    const canvas = within(canvasElement);
    const today = canvas.getByRole('group', {name: 'Today'});
    await expect(within(today).getAllByRole('listitem').length).toBeGreaterThan(0);
    await expect(canvas.getByRole('group', {name: 'Yesterday'})).toBeVisible();
  },
};

function PagedLog(props: {readonly onLoadMore: () => void}) {
  const [count, setCount] = useState(PAGE_SIZE);
  const [loadingMore, setLoadingMore] = useState(false);

  return (
    <TimelineList<LogEntry>
      items={LOG.slice(0, count)}
      getId={(entry) => entry.id}
      getTimestamp={(entry) => entry.at}
      getTone={(entry) => entry.tone}
      renderItem={(entry) => <LogItem entry={entry} />}
      locale="en-US"
      timeZone="UTC"
      hasMore={count < LOG.length}
      loadingMore={loadingMore}
      onLoadMore={() => {
        props.onLoadMore();
        setLoadingMore(true);
        // Stands in for fetching the next cursor's page.
        setTimeout(() => {
          setCount((current) => current + PAGE_SIZE);
          setLoadingMore(false);
        }, 400);
      }}
    />
  );
}

const onLoadMore = fn();

/**
 * Cursor paging. "Show older" asks the host for the next page; while it loads the button
 * shows a spinner and cannot be pressed twice. The host appends the page to `items`, and
 * the button goes once there is nothing older.
 */
export const Paging: Story = {
  render: () => <PagedLog onLoadMore={onLoadMore} />,
  play: async ({canvasElement}) => {
    const canvas = within(canvasElement);
    const before = canvas.getAllByRole('listitem').length;

    await userEvent.click(canvas.getByRole('button', {name: 'Show older'}));
    await expect(onLoadMore).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(canvas.getAllByRole('listitem').length).toBe(before + PAGE_SIZE));
  },
};

/**
 * A change history. Entries with changed fields expand in place to list them; the toggle is
 * a button with `aria-expanded`, so it works from the keyboard. `hasDetail` leaves the
 * toggle off entries with nothing to show.
 */
export const ChangeHistory: Story = {
  render: () => (
    <TimelineList<HistoryEntry>
      items={HISTORY}
      getId={(entry) => entry.id}
      getTimestamp={(entry) => entry.at}
      getTone={(entry) => (entry.changes.length > 0 ? 'info' : 'neutral')}
      locale="en-US"
      timeZone="UTC"
      renderItem={(entry) => (
        <>
          <Typography variant="body2">{entry.summary}</Typography>
          <Typography variant="caption" sx={{color: 'text.secondary'}}>
            {entry.actor}
          </Typography>
        </>
      )}
      hasDetail={(entry) => entry.changes.length > 0}
      renderDetail={(entry) => (
        <Box component="dl" sx={{display: 'grid', gridTemplateColumns: 'auto 1fr', columnGap: 2, rowGap: 0.5, m: 0}}>
          {entry.changes.map((change) => (
            <Box key={change.field} sx={{display: 'contents'}}>
              <Typography component="dt" variant="body2" sx={{color: 'text.secondary'}}>
                {change.field}
              </Typography>
              <Typography component="dd" variant="body2" sx={{m: 0}}>
                {change.from} → {change.to}
              </Typography>
            </Box>
          ))}
        </Box>
      )}
    />
  ),
  play: async ({canvasElement}) => {
    const canvas = within(canvasElement);
    const toggles = canvas.getAllByRole('button', {name: 'Show details'});
    await expect(toggles).toHaveLength(3);

    const [first] = toggles;
    if (!first) throw new Error('no toggle');
    first.focus();
    await userEvent.keyboard('{Enter}');
    await expect(first).toHaveAttribute('aria-expanded', 'true');
    await expect(await canvas.findByText('+1 555 0100 → +1 555 0199')).toBeVisible();

    await userEvent.click(first);
    await expect(first).toHaveAttribute('aria-expanded', 'false');
  },
};

function SelectableLog() {
  const [selected, setSelected] = useState<LogEntry | null>(null);

  return (
    <Box sx={{display: 'grid', gridTemplateColumns: {xs: '1fr', md: '2fr 1fr'}, gap: 2, alignItems: 'start'}}>
      <TimelineList<LogEntry>
        items={LOG.slice(0, PAGE_SIZE)}
        getId={(entry) => entry.id}
        getTimestamp={(entry) => entry.at}
        getTone={(entry) => entry.tone}
        renderItem={(entry) => <LogItem entry={entry} />}
        locale="en-US"
        timeZone="UTC"
        selectedId={selected?.id ?? null}
        onSelect={setSelected}
      />
      <Paper variant="outlined" sx={{p: 2}} aria-label="Selected entry" role="region">
        {selected ? (
          <>
            <Typography variant="subtitle1">{selected.title}</Typography>
            <Typography variant="body2" sx={{color: 'text.secondary'}}>
              {selected.kind}
            </Typography>
          </>
        ) : (
          <Typography variant="body2" sx={{color: 'text.secondary'}}>
            Pick an entry to see it here.
          </Typography>
        )}
      </Paper>
    </Box>
  );
}

/**
 * Selection for a side card. Each entry is a button that reports itself; the selected one is
 * highlighted and marked `aria-current`. The card is the host's.
 */
export const Selection: Story = {
  decorators: [
    (Story) => (
      <Box sx={{maxWidth: 960}}>
        <Story />
      </Box>
    ),
  ],
  render: () => <SelectableLog />,
  play: async ({canvasElement}) => {
    const canvas = within(canvasElement);
    const entry = canvas.getAllByRole('button', {name: /Self-check passed/})[0];
    if (!entry) throw new Error('no entry');

    await userEvent.click(entry);
    await expect(entry).toHaveAttribute('aria-current', 'true');
    const card = canvas.getByRole('region', {name: 'Selected entry'});
    await expect(within(card).getByText('Self-check passed')).toBeVisible();
  },
};

/** Day headers in the host's own words, through `formatDayLabel`, and every label overridden. */
export const HostLabels: Story = {
  args: {
    formatDayLabel: (day) => {
      if (day.daysAgo === 0) return 'Aujourd’hui';
      if (day.daysAgo === 1) return 'Hier';
      return new Intl.DateTimeFormat('fr-FR', {dateStyle: 'full', timeZone: 'UTC'}).format(day.date ?? undefined);
    },
    locale: 'fr-FR',
    hasMore: true,
    onLoadMore: fn(),
    labels: {showOlder: 'Plus anciens'},
  },
  play: async ({args, canvasElement}) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('group', {name: 'Aujourd’hui'})).toBeVisible();
    await userEvent.click(canvas.getByRole('button', {name: 'Plus anciens'}));
    await expect(args.onLoadMore).toHaveBeenCalled();
  },
};

/** No entries: the empty text, from `labels.empty`. `slots.empty` replaces it outright. */
export const Empty: Story = {
  args: {items: [], labels: {empty: 'No activity in this period'}},
  play: async ({canvasElement}) => {
    await expect(within(canvasElement).getByText('No activity in this period')).toBeVisible();
  },
};

/** The first page loading: a placeholder named by `labels.loading`. */
export const Loading: Story = {
  args: {items: [], loading: true},
  play: async ({canvasElement}) => {
    await expect(within(canvasElement).getByRole('status', {name: 'Loading'})).toBeInTheDocument();
  },
};

/** The first page failed. With `onRetry` the error offers a retry button. */
export const Failed: Story = {
  args: {items: [], error: true, onRetry: fn()},
  play: async ({args, canvasElement}) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('alert')).toHaveTextContent('This list could not be loaded.');
    await userEvent.click(canvas.getByRole('button', {name: 'Try again'}));
    await expect(args.onRetry).toHaveBeenCalled();
  },
};
