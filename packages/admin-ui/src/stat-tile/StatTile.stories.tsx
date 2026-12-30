import Box from '@mui/material/Box';
import type {Meta, StoryObj} from '@storybook/react-vite';
import {useState} from 'react';
import {expect, fn, userEvent, within} from 'storybook/test';

import type {StatusTone} from '../tone.js';
import {StatTile} from './StatTile.js';
import {StatTileRow} from './StatTileRow.js';

function showcase(...props: readonly string[]) {
  return {
    controls: {include: [...props]},
    docs: {controls: {include: [...props]}},
  };
}

const meta = {
  title: 'AdminUI/StatTile',
  component: StatTile,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component: [
          'One figure on a dashboard: a label, a value, an optional secondary line and a tone from',
          'the theme palette. Give it `onClick` and it becomes a toggle button whose pressed state is',
          '`selected`, so a row of tiles can filter the list under it. `StatTileRow` lays tiles out',
          'in a row that wraps on narrow screens.',
        ].join(' '),
      },
    },
  },
  args: {
    label: 'Connected',
    value: '18 of 20',
    secondary: 'Updated a minute ago',
    tone: 'ok',
  },
  decorators: [
    (Story) => (
      <Box sx={{maxWidth: 280}}>
        <Story />
      </Box>
    ),
  ],
} satisfies Meta<typeof StatTile>;

export default meta;
type Story = StoryObj<typeof meta>;

/** A static tile. With no `onClick` it is text, not a control, and `selected` is visual only. */
export const Default: Story = {
  parameters: showcase('label', 'value', 'secondary', 'tone', 'loading', 'selected'),
  play: async ({canvasElement}) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('18 of 20')).toBeVisible();
    await expect(canvas.queryByRole('button', {name: /Connected/})).toBeNull();
  },
};

const TONES: readonly StatusTone[] = ['neutral', 'ok', 'warn', 'error', 'info'];

/** Every tone side by side. Switch the theme in the toolbar: the accents follow its palette. */
export const Tones: Story = {
  decorators: [
    (Story) => (
      <Box sx={{width: 960, maxWidth: '100%'}}>
        <Story />
      </Box>
    ),
  ],
  render: () => (
    <StatTileRow label="Tones">
      {TONES.map((tone) => (
        <StatTile key={tone} label={tone} value={42} secondary="Sample figure" tone={tone} />
      ))}
    </StatTileRow>
  ),
  play: async ({canvasElement}) => {
    const row = within(canvasElement).getByRole('group', {name: 'Tones'});
    await expect(within(row).getAllByText('Sample figure')).toHaveLength(TONES.length);
  },
};

type Filter = 'connected' | 'updates' | 'errors' | 'review';

function FilterRow({onFilterChange}: {readonly onFilterChange: (filter: Filter | null) => void}) {
  const [filter, setFilter] = useState<Filter | null>(null);
  const toggle = (next: Filter) => {
    const value = filter === next ? null : next;
    setFilter(value);
    onFilterChange(value);
  };

  return (
    <StatTileRow label="Summary">
      <StatTile
        label="Connected"
        value="18 of 20"
        tone="ok"
        selected={filter === 'connected'}
        onClick={() => toggle('connected')}
      />
      <StatTile
        label="Pending updates"
        value={3}
        tone="info"
        selected={filter === 'updates'}
        onClick={() => toggle('updates')}
      />
      <StatTile
        label="Errors"
        value={1}
        secondary="Since yesterday"
        tone="error"
        selected={filter === 'errors'}
        onClick={() => toggle('errors')}
      />
      <StatTile
        label="Needs a look"
        value={4}
        tone="warn"
        selected={filter === 'review'}
        onClick={() => toggle('review')}
      />
    </StatTileRow>
  );
}

const onFilterChange = fn();

/**
 * Tiles as filter toggles. Each is a button with `aria-pressed`; pressing the active one
 * again clears the filter. The host owns which one is selected.
 */
export const AsFilters: Story = {
  decorators: [
    (Story) => (
      <Box sx={{width: 960, maxWidth: '100%'}}>
        <Story />
      </Box>
    ),
  ],
  render: () => <FilterRow onFilterChange={onFilterChange} />,
  play: async ({canvasElement}) => {
    const canvas = within(canvasElement);
    const errors = canvas.getByRole('button', {name: /Errors/});
    await expect(errors).toHaveAttribute('aria-pressed', 'false');

    await userEvent.click(errors);
    await expect(errors).toHaveAttribute('aria-pressed', 'true');
    await expect(onFilterChange).toHaveBeenLastCalledWith('errors');

    await userEvent.click(canvas.getByRole('button', {name: /Needs a look/}));
    await expect(errors).toHaveAttribute('aria-pressed', 'false');

    await userEvent.click(canvas.getByRole('button', {name: /Needs a look/}));
    await expect(onFilterChange).toHaveBeenLastCalledWith(null);
  },
};

/**
 * An action under the value: a button here, or a link when given `href`. It sits outside the
 * tile's own button, so a tile can filter and link at once.
 */
export const WithAction: Story = {
  args: {
    label: 'Needs a look',
    value: 4,
    secondary: undefined,
    tone: 'warn',
    action: {label: 'Review', onClick: fn()},
  },
  parameters: showcase('label', 'value', 'tone', 'action'),
  play: async ({args, canvasElement}) => {
    await userEvent.click(within(canvasElement).getByRole('button', {name: 'Review'}));
    await expect(args.action?.onClick).toHaveBeenCalled();
  },
};

/** While the figure loads, a placeholder holds its place and the tile is marked busy. */
export const Loading: Story = {
  args: {loading: true},
  parameters: showcase('label', 'value', 'secondary', 'loading'),
  play: async ({canvasElement}) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('Connected')).toBeVisible();
    await expect(canvas.queryByText('18 of 20')).toBeNull();
    await expect(canvasElement.querySelector('[aria-busy="true"]')).not.toBeNull();
  },
};
