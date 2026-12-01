import {AdapterDateFns} from '@mui/x-date-pickers/AdapterDateFns';
import {AdapterDayjs} from '@mui/x-date-pickers/AdapterDayjs';
import {LocalizationProvider} from '@mui/x-date-pickers/LocalizationProvider';
import type {MuiPickersAdapter} from '@mui/x-date-pickers/models';
import type {AnyFormApi} from '@tanstack/react-form';
import {act, render, screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {createRef} from 'react';
import type {ReactNode} from 'react';

import {FieldHarness} from '../test/FieldHarness.js';
import type {FieldHarnessProps} from '../test/FieldHarness.js';
import {DateTimeField} from './DateTimeField.js';

function hiddenInput(group: HTMLElement): HTMLElement {
  return within(group).getByRole('textbox', {hidden: true});
}

function firstSection(group: HTMLElement): HTMLElement {
  const [section] = within(group).getAllByRole('spinbutton');
  if (!section) throw new Error('The picker group has no sections');
  return section;
}

// The tests run in whatever zone the machine is in, so every instant is built from local parts.
const at = (...parts: [number, number, number, number, number]) => new Date(...parts).toISOString();

const ADAPTERS: [string, new () => MuiPickersAdapter][] = [
  ['date-fns', AdapterDateFns],
  ['dayjs', AdapterDayjs],
];

describe.each(ADAPTERS)('DateTimeField under %s', (_name, Adapter) => {
  function renderPicker(field: ReactNode, harness: Omit<FieldHarnessProps, 'children'>) {
    return render(
      <LocalizationProvider dateAdapter={Adapter}>
        <FieldHarness {...harness}>{field}</FieldHarness>
      </LocalizationProvider>,
    );
  }

  async function submitted(user: ReturnType<typeof userEvent.setup>) {
    await user.click(screen.getByRole('button', {name: 'Submit'}));
    return screen.getByLabelText('Submitted value').textContent;
  }

  it('shows a stored instant at the local time it stands for', () => {
    renderPicker(<DateTimeField label="From" ampm={false} />, {defaultValue: at(2026, 2, 9, 14, 30)});
    expect(hiddenInput(screen.getByRole('group', {name: 'From'}))).toHaveValue('03/09/2026 14:30');
  });

  it('stores what the user types as a UTC instant', async () => {
    const user = userEvent.setup();
    renderPicker(<DateTimeField label="From" ampm={false} />, {defaultValue: null});
    await user.click(firstSection(screen.getByRole('group', {name: 'From'})));
    await user.keyboard('011520260905');
    expect(await submitted(user)).toBe(JSON.stringify(at(2026, 0, 15, 9, 5)));
  });

  it('keeps a half-typed value on screen while the form holds null', async () => {
    const user = userEvent.setup();
    renderPicker(<DateTimeField label="From" ampm={false} />, {defaultValue: null});
    const group = screen.getByRole('group', {name: 'From'});
    await user.click(firstSection(group));
    await user.keyboard('04');
    expect(hiddenInput(group)).toHaveValue('04/DD/YYYY hh:mm');
    expect(await submitted(user)).toBe('null');
  });

  it('follows a value set from outside', () => {
    const formRef = createRef<AnyFormApi>();
    renderPicker(<DateTimeField label="From" ampm={false} />, {defaultValue: null, formRef});
    act(() => formRef.current?.setFieldValue('value', at(2026, 6, 4, 18, 0)));
    expect(hiddenInput(screen.getByRole('group', {name: 'From'}))).toHaveValue('07/04/2026 18:00');
  });

  it.each([
    ['a calendar day', '2026-03-09'],
    ['a time with no zone', '2026-03-09T14:30'],
    ['a number', 1_773_000_000_000],
  ])('renders %s as empty, and warns', (_case, stored) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    renderPicker(<DateTimeField label="From" ampm={false} />, {defaultValue: stored});
    expect(hiddenInput(screen.getByRole('group', {name: 'From'}))).toHaveValue('');
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.[0]).toContain('expects an ISO 8601 instant');
  });

  it('keeps an instant before minDateTime out of the value', async () => {
    const user = userEvent.setup();
    renderPicker(<DateTimeField label="To" ampm={false} minDateTime={at(2026, 2, 9, 12, 0)} />, {
      defaultValue: null,
    });
    const group = screen.getByRole('group', {name: 'To'});
    await user.click(firstSection(group));
    await user.keyboard('030920261130');
    expect(group).toHaveAttribute('aria-invalid', 'true');
    expect(await submitted(user)).toBe('null');
  });

  it('wires the error and the form id onto the group', async () => {
    const user = userEvent.setup();
    renderPicker(<DateTimeField label="From" required />, {
      defaultValue: null,
      validate: (value) => (value ? undefined : 'Pick a moment'),
    });
    await user.click(screen.getByRole('button', {name: 'Submit'}));
    const group = screen.getByRole('group', {name: /From/});
    expect(group).toHaveAttribute('aria-invalid', 'true');
    for (const section of within(group).getAllByRole('spinbutton')) expect(section).toBeRequired();
    expect(group).toHaveAttribute('data-form-id');
    expect(group).toHaveAccessibleDescription('Pick a moment');
  });
});
