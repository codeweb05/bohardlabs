import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import {AdapterDateFns} from '@mui/x-date-pickers/AdapterDateFns';
import {LocalizationProvider} from '@mui/x-date-pickers/LocalizationProvider';
import type {Meta, StoryObj} from '@storybook/react-vite';
import {useState} from 'react';
import {expect, screen, userEvent, within} from 'storybook/test';

import {ControlledField} from '../fields/ControlledField.js';
import {SelectField} from '../fields/SelectField.js';
import {DateField} from '../pickers/DateField.js';

const STATUSES = [
  {value: 'open', label: 'Open'},
  {value: 'closed', label: 'Closed'},
];

/**
 * A list page's filter bar: no form, the page holds each filter in its own state (or its
 * URL), and an API refusal shows under the field it names.
 */
function FilterBar() {
  const [status, setStatus] = useState<string | null>(null);
  const [from, setFrom] = useState<string | null>('2026-03-09');
  const [to, setTo] = useState<string | null>('2026-03-01');
  // Stands in for the API's refusal of the range, which the page reads from the response.
  const refusal = from !== null && to !== null && to < from ? 'Ends before the start' : null;

  return (
    <Stack spacing={2} sx={{maxWidth: 420}}>
      <Stack direction="row" spacing={1}>
        <ControlledField value={status} onChange={setStatus}>
          <SelectField label="Status" options={STATUSES} emptyLabel="All" size="small" />
        </ControlledField>
        <ControlledField value={from} onChange={setFrom}>
          <DateField label="From" size="small" />
        </ControlledField>
        <ControlledField value={to} onChange={setTo} error={refusal}>
          <DateField label="To" size="small" />
        </ControlledField>
      </Stack>
      <output aria-label="Query">{JSON.stringify({status, from, to})}</output>
      <div>
        <Button
          onClick={() => {
            setStatus(null);
            setFrom(null);
            setTo(null);
          }}
        >
          Clear filters
        </Button>
      </div>
    </Stack>
  );
}

const meta = {
  title: 'Form/Controlled field',
  component: ControlledField,
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <LocalizationProvider dateAdapter={AdapterDateFns}>
        <Story />
      </LocalizationProvider>
    ),
  ],
  args: {value: null, onChange: () => {}, children: null},
  render: () => <FilterBar />,
} satisfies Meta<typeof ControlledField>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Fields bound to the page's own state, with the page's error under To and a reset from outside. */
export const FilterBarOutsideAForm: Story = {
  name: 'Filter bar outside a form',
  play: async ({canvasElement}) => {
    const canvas = within(canvasElement);
    const to = canvas.getByRole('group', {name: 'To'});
    await expect(to).toHaveAccessibleDescription('Ends before the start');

    await userEvent.click(canvas.getByRole('combobox', {name: /Status/}));
    await userEvent.click(await screen.findByRole('option', {name: 'Closed'}));
    await expect(canvas.getByLabelText('Query')).toHaveTextContent('"status":"closed"');

    await userEvent.click(canvas.getByRole('button', {name: 'Clear filters'}));
    await expect(canvas.getByLabelText('Query')).toHaveTextContent('{"status":null,"from":null,"to":null}');
    await expect(to).not.toHaveAccessibleDescription('Ends before the start');
  },
};
