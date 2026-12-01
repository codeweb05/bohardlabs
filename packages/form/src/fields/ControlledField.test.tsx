import {AdapterDateFns} from '@mui/x-date-pickers/AdapterDateFns';
import {LocalizationProvider} from '@mui/x-date-pickers/LocalizationProvider';
import {render, screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {useState} from 'react';
import type {ReactNode} from 'react';

import {FormConfigProvider} from '../config/FormConfigContext.js';
import {DateField} from '../pickers/DateField.js';
import {ControlledField} from './ControlledField.js';
import {SelectField} from './SelectField.js';
import {TextField} from './TextField.js';

const STATUSES = [
  {value: 'open', label: 'Open'},
  {value: 'closed', label: 'Closed'},
];

/** A filter bar: the host holds the value, shows it, and can reset it from outside. */
function Host<T>({
  initial,
  reset,
  error,
  onReport,
  children,
}: Readonly<{
  initial: T;
  reset: T;
  error?: string | null;
  onReport?: (value: T) => void;
  children: ReactNode;
}>) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <ControlledField
        value={value}
        onChange={(next) => {
          onReport?.(next);
          setValue(next);
        }}
        error={error}
      >
        {children}
      </ControlledField>
      <output aria-label="Host value">{JSON.stringify(value)}</output>
      <button type="button" onClick={() => setValue(reset)}>
        Reset
      </button>
    </>
  );
}

const hostValue = () => screen.getByLabelText('Host value').textContent;

describe('ControlledField', () => {
  it('drives a TextField from the host value and reports each edit', async () => {
    const user = userEvent.setup();
    const onReport = vi.fn();
    render(
      <Host initial="ab" reset="" onReport={onReport}>
        <TextField label="Search" />
      </Host>,
    );
    const input = screen.getByRole('textbox', {name: 'Search'});
    expect(input).toHaveValue('ab');

    await user.type(input, 'c');

    expect(onReport).toHaveBeenLastCalledWith('abc');
    expect(hostValue()).toBe('"abc"');
  });

  it('follows a value the host sets, without reporting it back', async () => {
    const user = userEvent.setup();
    const onReport = vi.fn();
    render(
      <Host initial="ab" reset="" onReport={onReport}>
        <TextField label="Search" />
      </Host>,
    );

    await user.click(screen.getByRole('button', {name: 'Reset'}));

    expect(screen.getByRole('textbox', {name: 'Search'})).toHaveValue('');
    expect(onReport).not.toHaveBeenCalled();
  });

  it('drives a SelectField with its own value shape', async () => {
    const user = userEvent.setup();
    render(
      <Host<string | null> initial={null} reset={null}>
        <SelectField label="Status" options={STATUSES} emptyLabel="All" />
      </Host>,
    );

    await user.click(screen.getByRole('combobox', {name: /Status/}));
    await user.click(within(screen.getByRole('listbox')).getByRole('option', {name: 'Closed'}));
    expect(hostValue()).toBe('"closed"');

    await user.click(screen.getByRole('combobox', {name: /Status/}));
    await user.click(within(screen.getByRole('listbox')).getByRole('option', {name: 'All'}));
    expect(hostValue()).toBe('null');
  });

  it('drives a DateField, and takes the host reset', async () => {
    const user = userEvent.setup();
    render(
      <LocalizationProvider dateAdapter={AdapterDateFns}>
        <Host<string | null> initial="2026-03-09" reset={null}>
          <DateField label="Day" />
        </Host>
      </LocalizationProvider>,
    );
    const group = screen.getByRole('group', {name: 'Day'});
    const hidden = within(group).getByRole('textbox', {hidden: true});
    expect(hidden).toHaveValue('03/09/2026');

    const [month] = within(group).getAllByRole('spinbutton');
    if (!month) throw new Error('The picker has no sections');
    await user.click(month);
    await user.keyboard('04');
    expect(hostValue()).toBe('"2026-04-09"');

    await user.click(screen.getByRole('button', {name: 'Reset'}));
    expect(hidden).toHaveValue('');
  });

  it('shows the host error under the field while it is set, through formatError', async () => {
    const user = userEvent.setup();
    const field = (error: string | null) => (
      <FormConfigProvider formatError={(issue) => `Refused: ${issue.message}`}>
        <Host initial="x" reset="" error={error}>
          <TextField label="Search" />
        </Host>
      </FormConfigProvider>
    );
    const {rerender} = render(field('Too short'));
    const input = screen.getByRole('textbox', {name: 'Search'});
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Refused: Too short');

    // The host still says no after an edit, so the message stays.
    await user.type(input, 'y');
    expect(input).toHaveAccessibleDescription('Refused: Too short');

    rerender(field(null));
    expect(input).toHaveAttribute('aria-invalid', 'false');
  });

  it('keeps two fields side by side apart', async () => {
    const user = userEvent.setup();
    render(
      <>
        <Host initial="" reset="">
          <TextField label="First" />
        </Host>
        <Host initial="" reset="">
          <TextField label="Second" />
        </Host>
      </>,
    );
    await user.type(screen.getByRole('textbox', {name: 'First'}), 'one');
    expect(screen.getByRole('textbox', {name: 'Second'})).toHaveValue('');
  });
});
