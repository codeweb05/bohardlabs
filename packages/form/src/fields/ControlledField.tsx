import {useForm, useStore} from '@tanstack/react-form';
import type {AnyFieldApi} from '@tanstack/react-form';
import {useEffect, useRef} from 'react';
import type {ReactNode} from 'react';

import {fieldContext} from '../context.js';

export interface ControlledFieldProps<T> {
  /** The value the host holds. The field follows it whenever it changes. */
  readonly value: T;
  /** Called with each value the user enters, never for a change `value` made. */
  readonly onChange: (value: T) => void;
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

  // Typed `unknown` inside: TanStack's deep-key types cannot follow a generic `T`, and the
  // child field checks the shape it finds anyway.
  const form = useForm({defaultValues: {value: value as unknown}});
  const current = useStore(form.store, (state) => state.values.value);

  // The host to the form. Quiet, so it neither reports the move back nor clears the
  // child's own meta (IntegerListField keeps an entry error there).
  useEffect(() => {
    if (!Object.is(form.getFieldValue('value'), value)) form.setFieldValue('value', value, QUIET);
  }, [form, value]);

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
          if (!Object.is(next, latest.current.value)) latest.current.onChange(next as T);
        },
      }}
    >
      {(field) => <fieldContext.Provider value={field as AnyFieldApi}>{children}</fieldContext.Provider>}
    </form.Field>
  );
}
