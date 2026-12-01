import type {AnyFormApi} from '@tanstack/react-form';
import {act, render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {createRef} from 'react';

import {FieldHarness} from '../test/FieldHarness.js';
import {AutocompleteTextField} from './AutocompleteTextField.js';

const REVISIONS = ['A1', 'A2', 'B1'];

async function submitted(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', {name: 'Submit'}));
  return screen.getByLabelText('Submitted value').textContent;
}

describe('AutocompleteTextField', () => {
  it('offers the options that match what the user types', async () => {
    const user = userEvent.setup();
    render(
      <FieldHarness defaultValue="">
        <AutocompleteTextField label="Revision" options={REVISIONS} />
      </FieldHarness>,
    );
    await user.type(screen.getByRole('combobox', {name: 'Revision'}), 'a');
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(['A1', 'A2']);
  });

  it('stores a chosen option', async () => {
    const user = userEvent.setup();
    render(
      <FieldHarness defaultValue="">
        <AutocompleteTextField label="Revision" options={REVISIONS} />
      </FieldHarness>,
    );
    await user.type(screen.getByRole('combobox', {name: 'Revision'}), 'B');
    await user.click(screen.getByRole('option', {name: 'B1'}));
    expect(await submitted(user)).toBe('"B1"');
  });

  it('stores text that matches no option, without the user pressing Enter', async () => {
    const user = userEvent.setup();
    render(
      <FieldHarness defaultValue="">
        <AutocompleteTextField label="Revision" options={REVISIONS} />
      </FieldHarness>,
    );
    await user.type(screen.getByRole('combobox', {name: 'Revision'}), 'C7');
    expect(await submitted(user)).toBe('"C7"');
  });

  it('keeps a stored value that is not an option, and edits it', async () => {
    const user = userEvent.setup();
    render(
      <FieldHarness defaultValue="Z9">
        <AutocompleteTextField label="Revision" options={REVISIONS} />
      </FieldHarness>,
    );
    const input = screen.getByRole('combobox', {name: 'Revision'});
    expect(input).toHaveValue('Z9');
    await user.type(input, '{Backspace}8');
    expect(await submitted(user)).toBe('"Z8"');
  });

  it('holds an empty string once cleared', async () => {
    const user = userEvent.setup();
    render(
      <FieldHarness defaultValue="A1">
        <AutocompleteTextField label="Revision" options={REVISIONS} />
      </FieldHarness>,
    );
    await user.clear(screen.getByRole('combobox', {name: 'Revision'}));
    expect(await submitted(user)).toBe('""');
  });

  it('follows a value set from outside', () => {
    const formRef = createRef<AnyFormApi>();
    render(
      <FieldHarness defaultValue="" formRef={formRef}>
        <AutocompleteTextField label="Revision" options={REVISIONS} />
      </FieldHarness>,
    );
    act(() => formRef.current?.setFieldValue('value', 'A2'));
    expect(screen.getByRole('combobox', {name: 'Revision'})).toHaveValue('A2');
  });

  it('wires the error onto the input', async () => {
    const user = userEvent.setup();
    render(
      <FieldHarness defaultValue="" validate={(value) => (value ? undefined : 'Name a revision')}>
        <AutocompleteTextField label="Revision" options={REVISIONS} required />
      </FieldHarness>,
    );
    await user.click(screen.getByRole('button', {name: 'Submit'}));
    const input = screen.getByRole('combobox', {name: /Revision/});
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toBeRequired();
    expect(input).toHaveAccessibleDescription('Name a revision');
  });

  it('renders a value that is not a string as empty, and warns', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(
      <FieldHarness defaultValue={7}>
        <AutocompleteTextField label="Revision" options={REVISIONS} />
      </FieldHarness>,
    );
    expect(screen.getByRole('combobox', {name: 'Revision'})).toHaveValue('');
    expect(warn).toHaveBeenCalledTimes(1);
  });
});
