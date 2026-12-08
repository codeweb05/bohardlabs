import {useForm, useStore} from '@tanstack/react-form';
import type {AnyFieldApi} from '@tanstack/react-form';
import {useCallback, useEffect, useRef, useState} from 'react';
import type {ReactNode} from 'react';

import {draftContext, fieldContext} from '../context.js';

/** What a value `ControlledField` reports stands for, beside the value itself. */
export interface ControlledFieldChange {
  /**
   * `true` when the value holds null only because the field shows an entry it cannot hold
   * yet: a half-typed date, or one outside the picker's min or max (for `DateRangeField`, the
   * null is at that end). The user has not cleared the field, and the next readable entry is
   * reported as usual. `false` for every other change, a clear included, and always `false`
   * for a field that is not a date or time picker.
   */
  readonly isDraft: boolean;
}

export interface ControlledFieldProps<T> {
  /**
   * The value the host holds. The field follows it whenever it changes, and shows it again
   * after a reported change the host did not take, as a controlled input does.
   */
  readonly value: T;
  /**
   * Called with each value the user enters, never for a change `value` made. A date or time
   * picker reports null both when it is cleared and while its entry cannot be read; the second
   * argument's `isDraft` tells the two apart.
   */
  readonly onChange: (value: T, change: ControlledFieldChange) => void;
  /**
   * A message the host wants under the field, such as an API's refusal of a filter. It shows
   * while it is set, whatever the user types; `null` or unset shows none.
   */
  readonly error?: string | null;
  /** One of the package's fields, such as `<DateField label="From" />`. */
  readonly children: ReactNode;
}

const QUIET = {dontUpdateMeta: true, dontRunListeners: true, dontValidate: true} as const;

/**
 * One of the package's fields outside a form, bound to a value and an `onChange` the host
 * holds, as a plain MUI input is: a list page's filter bar, a toolbar's day picker. The
 * child renders and behaves as it does in a form, with the same value shape (`DateField`
 * holds `'YYYY-MM-DD' | null` here too), label, aria wiring and size.
 *
 * Each `ControlledField` keeps a one-field TanStack form of its own, so it needs no
 * `createAppForm` and no form around it. For several fields submitted together, use a form.
 *
 * A picker reports the null of a half-typed date as it always has, and says so through
 * `isDraft`, rather than holding the call back: a host that drops a filter on any null keeps
 * working, and a host that waits for a readable date checks one flag.
 *
 * The host is the source of truth. After each change reported with `isDraft: false`, the
 * field shows `value` again if the host left it where it was: a filter that maps a clear back
 * to its default day shows that day, not an empty picker. A draft stays on screen, so a
 * half-typed date is never pulled back while the user types.
 *
 * @example
 * <ControlledField value={day} onChange={setDay} error={refusal?.day}>
 *   <DateField label="Day" />
 * </ControlledField>
 */
export function ControlledField<T>({value, onChange, error, children}: Readonly<ControlledFieldProps<T>>) {
  const latest = useRef({value, onChange});
  useEffect(() => {
    latest.current = {value, onChange};
  }, [value, onChange]);
  // Set by a picker just before it writes, read and cleared by the listener that write runs.
  const draft = useRef(false);
  const noteDraft = useCallback((isDraft: boolean) => {
    draft.current = isDraft;
  }, []);
  // Counts the changes reported as not a draft, so the sync below runs again after each one
  // even when the host keeps `value` the same.
  const [reported, setReported] = useState(0);

  // Typed `unknown` inside: TanStack's deep-key types cannot follow a generic `T`, and the
  // child field checks the shape it finds anyway.
  const form = useForm({defaultValues: {value: value as unknown}});
  const current = useStore(form.store, (state) => state.values.value);

  // The host to the form, when `value` moves and after each reported change: a host that
  // kept its value gets it shown again. Quiet, so it neither reports the move back nor clears
  // the child's own meta (IntegerListField keeps an entry error there). The field's input
  // stays mounted, so focus stays where it was.
  useEffect(() => {
    if (!Object.is(form.getFieldValue('value'), value)) form.setFieldValue('value', value, QUIET);
  }, [form, value, reported]);

  // The host's message, set again after each edit, since an edit clears a server error.
  useEffect(() => {
    const message = error ?? undefined;
    if (form.getFieldMeta('value')?.errorMap.onServer === message) return;
    form.setFieldMeta('value', (meta) => ({
      ...meta,
      isTouched: meta.isTouched || message !== undefined,
      errorMap: {...meta.errorMap, onServer: message},
    }));
  }, [form, error, current]);

  return (
    <form.Field
      name="value"
      listeners={{
        onChange: ({value: next}) => {
          const isDraft = draft.current;
          draft.current = false;
          if (Object.is(next, latest.current.value)) return;
          latest.current.onChange(next as T, {isDraft});
          if (!isDraft) setReported((count) => count + 1);
        },
      }}
    >
      {(field) => (
        <fieldContext.Provider value={field as AnyFieldApi}>
          <draftContext.Provider value={noteDraft}>{children}</draftContext.Provider>
        </fieldContext.Provider>
      )}
    </form.Field>
  );
}
