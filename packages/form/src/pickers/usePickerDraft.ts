import {usePickerAdapter} from '@mui/x-date-pickers/hooks';
import type {FieldRef, MuiPickersAdapter, PickerValidDate} from '@mui/x-date-pickers/models';
import {useStore} from '@tanstack/react-form';
import {useContext, useRef, useState} from 'react';
import type {KeyboardEvent} from 'react';

import {draftContext, useFieldContext} from '../context.js';

type FromString = (adapter: MuiPickersAdapter, value: string | null) => PickerValidDate | null;
type ToString = (adapter: MuiPickersAdapter, date: PickerValidDate | null) => string | null;

/**
 * The picker's own value, kept beside the form's string. A half-typed date is an invalid
 * adapter date with no string form; the draft keeps it on screen while the form holds null.
 * A date the picker rejects (outside minDate or maxDate, or before 1900 while the year is
 * still being typed) is kept on screen the same way, and the form holds null.
 * When the form value changes from outside, or a reset untouches the field, the draft is
 * rebuilt from the value.
 *
 * A rejected draft can become valid with no edit, when a prop the picker validates against
 * changes (a wider minDate or maxDate, or the other end of a range). The picker then fires
 * only `onError(null)`, so `settle` stores the draft from there. It stores only the date the
 * user entered and the picker rejected, never a draft left over from before a rebuild.
 *
 * Each write first tells `draftContext` whether its null stands for such a draft or for an
 * empty picker, so `ControlledField` can pass that on to its host. Deleting one part of a full
 * date (Backspace on the day) also hands over a plain null while the other parts stay on
 * screen, so a null with no date is a draft when `fieldRef` shows another part still filled.
 * The picker calls `onChange` before it updates its sections, so `getSections` still holds the
 * entry before the delete, and `getActiveSectionIndex` names the part being deleted. A select
 * all, or the field's clear button, leaves no single part active, and counts as a clear.
 *
 * Once the picker holds null, deleting the parts that are left publishes nothing, so the
 * picker would empty with its host still told "draft". `keyDown` sees the delete that will
 * leave every part empty and reports it as a clear.
 */
export function usePickerDraft(
  value: string | null,
  fromString: FromString,
  toString: ToString,
  onChange: (value: string | null) => void,
) {
  const adapter = usePickerAdapter();
  const field = useFieldContext<unknown>();
  const noteDraft = useContext(draftContext);
  const isTouched = useStore(field.store, (state) => state.meta.isTouched);
  const [draft, setDraft] = useState(() => fromString(adapter, value));
  const [shownValue, setShownValue] = useState(value);
  // The string of the date the user entered and the picker rejected, the only draft `settle` may store.
  const [rejected, setRejected] = useState<string | null>(null);
  const [wasTouched, setWasTouched] = useState(isTouched);
  // Passed to the picker's field slot; read only inside `change` and `keyDown`.
  const fieldRef = useRef<FieldRef<PickerValidDate | null>>(null);
  if (value !== shownValue || (wasTouched && !isTouched)) {
    setShownValue(value);
    setDraft(fromString(adapter, value));
    setRejected(null);
  }
  if (isTouched !== wasTouched) setWasTouched(isTouched);

  const change = (date: PickerValidDate | null, context: {validationError: unknown}) => {
    const accepted = context.validationError === null;
    const next = accepted ? toString(adapter, date) : null;
    setDraft(date);
    setShownValue(next);
    setRejected(accepted ? null : toString(adapter, date));
    // A cleared picker hands over null; a half-typed or rejected one, a date with no value;
    // one with a single part deleted, null while another part is still filled.
    noteDraft(next === null && (date !== null || hasOtherPartFilled(fieldRef.current)));
    onChange(next);
  };

  const settle = (error: unknown) => {
    if (error !== null || rejected === null) return;
    const next = toString(adapter, draft);
    /* v8 ignore start: never true, `change` sets draft and `rejected` together and leaves the value null */
    if (next !== rejected || next === value) return;
    /* v8 ignore stop */
    setRejected(null);
    setShownValue(next);
    noteDraft(false);
    onChange(next);
  };

  const keyDown = (event: KeyboardEvent) => {
    if (draft !== null || (event.key !== 'Backspace' && event.key !== 'Delete')) return;
    if (!emptiesEveryPart(fieldRef.current)) return;
    noteDraft(false);
    onChange(null);
  };

  return {draft, change, settle, fieldRef, keyDown};
}

/** Whether a delete now leaves every part empty: the last filled part, or a select all. */
function emptiesEveryPart(field: FieldRef<PickerValidDate | null> | null) {
  if (field === null) return false;
  const active = field.getActiveSectionIndex();
  const filled = field.getSections().flatMap((section, index) => (section.value === '' ? [] : [index]));
  return filled.length > 0 && (active === null || filled.every((index) => index === active));
}

/** Whether a part other than the one being deleted still holds an entry. */
function hasOtherPartFilled(field: FieldRef<PickerValidDate | null> | null) {
  const active = field?.getActiveSectionIndex() ?? null;
  if (field === null || active === null) return false;
  return field.getSections().some((section, index) => index !== active && section.value !== '');
}
