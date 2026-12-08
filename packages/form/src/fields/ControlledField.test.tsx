import {AdapterDateFns} from '@mui/x-date-pickers/AdapterDateFns';
import {LocalizationProvider} from '@mui/x-date-pickers/LocalizationProvider';
import {render, screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {useState} from 'react';
import type {ReactNode} from 'react';

import {FormConfigProvider} from '../config/FormConfigContext.js';
import {DateField} from '../pickers/DateField.js';
import {DateRangeField} from '../pickers/DateRangeField.js';
import {DateTimeField} from '../pickers/DateTimeField.js';
import {ControlledField} from './ControlledField.js';
import type {ControlledFieldChange} from './ControlledField.js';
import {SelectField} from './SelectField.js';
import {TextField} from './TextField.js';

const STATUSES = [
  {value: 'open', label: 'Open'},
  {value: 'closed', label: 'Closed'},
];

/**
 * A filter bar: the host holds the value, shows it, and can reset it from outside. `take`
 * turns a reported value into the one the host keeps, such as a default day for a clear.
 */
function Host<T>({
  initial,
  reset,
  error,
  onReport,
  take = (next) => next,
  children,
}: Readonly<{
  initial: T;
  reset: T;
  error?: string | null;
  onReport?: (value: T, change: ControlledFieldChange) => void;
  take?: (value: T, change: ControlledFieldChange, held: T) => T;
  children: ReactNode;
}>) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <ControlledField
        value={value}
        onChange={(next, change) => {
          onReport?.(next, change);
          setValue((held) => take(next, change, held));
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

    expect(onReport).toHaveBeenLastCalledWith('abc', {isDraft: false});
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

// The tests run in whatever zone the machine is in, so every instant is built from local parts.
const at = (...parts: [number, number, number, number, number]) => new Date(...parts).toISOString();

const PICKERS: [string, ReactNode, string, string][] = [
  ['DateField', <DateField key="day" label="Day" />, '2026-03-09', '2027-03-09'],
  [
    'DateTimeField',
    <DateTimeField key="day" label="Day" ampm={false} />,
    at(2026, 2, 9, 14, 30),
    at(2027, 2, 9, 14, 30),
  ],
];

describe.each(PICKERS)('ControlledField around a %s', (_name, picker, initial, nextYear) => {
  function mountPicker(
    onReport: (value: string | null, change: ControlledFieldChange) => void,
    take?: (value: string | null, change: ControlledFieldChange, held: string | null) => string | null,
  ) {
    render(
      <LocalizationProvider dateAdapter={AdapterDateFns}>
        <Host<string | null> initial={initial} reset={null} onReport={onReport} take={take}>
          {picker}
        </Host>
      </LocalizationProvider>,
    );
    const group = screen.getByRole('group', {name: 'Day'});
    // Month, day, year, then the time's sections.
    const year = within(group).getAllByRole('spinbutton')[2];
    if (!year) throw new Error('The picker has no year section');
    return year;
  }

  it('reports a clear as null that is not a draft', async () => {
    const user = userEvent.setup();
    const onReport = vi.fn();
    const year = mountPicker(onReport);

    await user.click(year);
    await user.keyboard('{Control>}a{/Control}{Backspace}');

    expect(onReport).toHaveBeenLastCalledWith(null, {isDraft: false});
    expect(hostValue()).toBe('null');
  });

  it('reports a half-typed year as a draft, not a clear', async () => {
    const user = userEvent.setup();
    const onReport = vi.fn();
    const year = mountPicker(onReport);

    await user.click(year);
    await user.keyboard('20');

    expect(onReport).toHaveBeenCalled();
    expect(onReport).toHaveBeenLastCalledWith(null, {isDraft: true});
    expect(onReport).not.toHaveBeenCalledWith(null, {isDraft: false});
  });

  it('reports a deleted day as a draft, not a clear', async () => {
    const user = userEvent.setup();
    const onReport = vi.fn();
    mountPicker(onReport);
    const day = within(screen.getByRole('group', {name: 'Day'})).getAllByRole('spinbutton')[1];
    if (!day) throw new Error('The picker has no day section');

    await user.click(day);
    await user.keyboard('{Backspace}');

    expect(onReport).toHaveBeenLastCalledWith(null, {isDraft: true});
    expect(onReport).not.toHaveBeenCalledWith(null, {isDraft: false});
  });

  it('reports a clear once every part is deleted', async () => {
    const user = userEvent.setup();
    const onReport = vi.fn();
    // A host that waits out drafts still holds the date when the last part goes, so it hears the clear.
    mountPicker(onReport, (next, {isDraft}, held) => (isDraft ? held : next));
    const group = screen.getByRole('group', {name: 'Day'});
    const count = within(group).getAllByRole('spinbutton').length;

    for (let index = 0; index < count; index += 1) {
      const part = within(group).getAllByRole('spinbutton')[index];
      if (!part) throw new Error(`The picker has no section ${index}`);
      await user.click(part);
      await user.keyboard('{Backspace}');
    }

    expect(onReport).toHaveBeenCalledWith(null, {isDraft: true});
    expect(onReport).toHaveBeenLastCalledWith(null, {isDraft: false});
    expect(within(group).getByRole('textbox', {hidden: true})).toHaveValue('');
  });

  it('reports a complete date as its value', async () => {
    const user = userEvent.setup();
    const onReport = vi.fn();
    const year = mountPicker(onReport);

    await user.click(year);
    await user.keyboard('2027');

    expect(onReport).toHaveBeenLastCalledWith(nextYear, {isDraft: false});
    expect(hostValue()).toBe(JSON.stringify(nextYear));
  });
});

describe('ControlledField around a host that keeps its value', () => {
  // A search box that falls back to "all" when emptied.
  const allWhenEmpty = (next: string) => (next === '' ? 'all' : next);

  it('shows the host value again when a cleared TextField is mapped back to it', async () => {
    const user = userEvent.setup();
    const onReport = vi.fn();
    render(
      <Host initial="all" reset="" onReport={onReport} take={allWhenEmpty}>
        <TextField label="Search" />
      </Host>,
    );
    const input = screen.getByRole('textbox', {name: 'Search'});

    await user.clear(input);

    expect(onReport).toHaveBeenLastCalledWith('', {isDraft: false});
    expect(hostValue()).toBe('"all"');
    expect(input).toHaveValue('all');
    expect(input).toHaveFocus();
  });

  it('still shows an edit the same host takes', async () => {
    const user = userEvent.setup();
    render(
      <Host initial="all" reset="" take={allWhenEmpty}>
        <TextField label="Search" />
      </Host>,
    );
    const input = screen.getByRole('textbox', {name: 'Search'});

    await user.type(input, 'x');

    expect(hostValue()).toBe('"allx"');
    expect(input).toHaveValue('allx');
    expect(input).toHaveFocus();
  });

  // The admin filter: a default day, a clear mapped back to it, drafts waited out.
  const DEFAULT_DAY = '2026-03-09';
  const defaultDayOnClear = (next: string | null, {isDraft}: ControlledFieldChange, held: string | null) =>
    isDraft ? held : (next ?? DEFAULT_DAY);

  function mountDay(onReport?: (value: string | null, change: ControlledFieldChange) => void) {
    render(
      <LocalizationProvider dateAdapter={AdapterDateFns}>
        <Host<string | null> initial={DEFAULT_DAY} reset={null} onReport={onReport} take={defaultDayOnClear}>
          <DateField label="Day" />
        </Host>
      </LocalizationProvider>,
    );
    const group = screen.getByRole('group', {name: 'Day'});
    const hidden = within(group).getByRole('textbox', {hidden: true});
    const [month, , year] = within(group).getAllByRole('spinbutton');
    if (!month || !year) throw new Error('The picker has no sections');
    return {hidden, month, year};
  }

  it('shows the default day again when a DateField is cleared and the host keeps it', async () => {
    const user = userEvent.setup();
    const onReport = vi.fn();
    const {hidden, year} = mountDay(onReport);

    await user.click(year);
    await user.keyboard('{Control>}a{/Control}{Backspace}');

    expect(onReport).toHaveBeenLastCalledWith(null, {isDraft: false});
    expect(hostValue()).toBe(JSON.stringify(DEFAULT_DAY));
    expect(hidden).toHaveValue('03/09/2026');
  });

  it('keeps a half-typed DateField on screen while the host waits it out', async () => {
    const user = userEvent.setup();
    const onReport = vi.fn();
    const {hidden, year} = mountDay(onReport);

    await user.click(year);
    await user.keyboard('20');

    expect(onReport).toHaveBeenLastCalledWith(null, {isDraft: true});
    expect(hostValue()).toBe(JSON.stringify(DEFAULT_DAY));
    expect(hidden).not.toHaveValue('03/09/2026');
    expect(hidden).not.toHaveValue('');
  });

  it('shows a day the same host takes', async () => {
    const user = userEvent.setup();
    const {hidden, month} = mountDay();

    await user.click(month);
    await user.keyboard('04');

    expect(hostValue()).toBe('"2026-04-09"');
    expect(hidden).toHaveValue('04/09/2026');
  });
});

describe('ControlledField around a DateRangeField', () => {
  it('reports a day deleted from one end as a draft', async () => {
    const user = userEvent.setup();
    const onReport = vi.fn();
    render(
      <LocalizationProvider dateAdapter={AdapterDateFns}>
        <Host<{start: string | null; end: string | null}>
          initial={{start: '2026-05-01', end: '2026-05-04'}}
          reset={{start: null, end: null}}
          onReport={onReport}
        >
          <DateRangeField label="Stay" />
        </Host>
      </LocalizationProvider>,
    );
    const start = within(screen.getByRole('group', {name: 'Stay'})).getByRole('group', {name: 'Start'});
    const day = within(start).getAllByRole('spinbutton')[1];
    if (!day) throw new Error('The start picker has no day section');

    await user.click(day);
    await user.keyboard('{Backspace}');

    expect(onReport).toHaveBeenLastCalledWith({start: null, end: '2026-05-04'}, {isDraft: true});
  });
});
