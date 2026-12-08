import {DatePicker} from '@mui/x-date-pickers/DatePicker';
import {usePickerAdapter} from '@mui/x-date-pickers/hooks';

import {useFieldSize} from '../config/FormConfigContext.js';
import {LabelledByShell} from '../core/LabelledByShell.js';
import type {CommonFieldProps} from '../core/types.js';
import {useFieldBinding} from '../core/useFieldBinding.js';
import type {ValueExpectation} from '../core/valueChecks.js';
import {dateFromString, dateToString, isDateString} from './dateStrings.js';
import {pickerSlotProps} from './pickerSlotProps.js';
import type {PickerBinding} from './pickerSlotProps.js';
import {usePickerDraft} from './usePickerDraft.js';

export interface DateFieldProps extends CommonFieldProps {
  /** `YYYY-MM-DD`. */
  readonly minDate?: string;
  /** `YYYY-MM-DD`. */
  readonly maxDate?: string;
  readonly disablePast?: boolean;
  readonly disableFuture?: boolean;
}

export const NULLABLE_DATE_STRING: ValueExpectation = {
  test: (value) => value === null || isDateString(value),
  description: "a 'YYYY-MM-DD' string or null",
};

/**
 * A calendar day, stored as `'YYYY-MM-DD'` so no timezone can move it. The layout is
 * `LabelledByShell`: the picker is a group of sections, not an input a `<label for>` can name.
 */
export function DateField({
  label,
  description,
  required,
  tooltip,
  disabled,
  autoFocus,
  size,
  minDate,
  maxDate,
  disablePast,
  disableFuture,
}: Readonly<DateFieldProps>) {
  const binding = useFieldBinding<string | null>({required, expect: NULLABLE_DATE_STRING});

  return (
    <LabelledByShell
      binding={binding}
      label={label}
      description={description}
      required={required}
      tooltip={tooltip}
      disabled={disabled}
    >
      <DateInput
        binding={binding}
        labelledBy={binding.labelId}
        value={binding.value ?? null}
        onChange={binding.setValue}
        minDate={minDate}
        maxDate={maxDate}
        disablePast={disablePast}
        disableFuture={disableFuture}
        disabled={disabled}
        autoFocus={autoFocus}
        size={size}
      />
    </LabelledByShell>
  );
}

export interface DateInputProps extends Pick<DateFieldProps, 'minDate' | 'maxDate' | 'disablePast' | 'disableFuture'> {
  readonly binding: PickerBinding;
  /** The id of the element that names this picker. */
  readonly labelledBy: string;
  readonly value: string | null;
  readonly onChange: (value: string | null) => void;
  readonly disabled?: boolean;
  readonly autoFocus?: boolean;
  readonly size?: CommonFieldProps['size'];
}

/** One `DatePicker` over a `'YYYY-MM-DD'` value. `DateField` renders one, `DateRangeField` two. */
export function DateInput({
  binding,
  labelledBy,
  value,
  onChange,
  minDate,
  maxDate,
  disablePast,
  disableFuture,
  disabled,
  autoFocus,
  size,
}: Readonly<DateInputProps>) {
  const fieldSize = useFieldSize(size);
  const adapter = usePickerAdapter();
  const {draft, change, settle, fieldRef, keyDown} = usePickerDraft(value, dateFromString, dateToString, onChange);

  return (
    <DatePicker
      value={draft}
      onChange={change}
      onError={settle}
      onClose={binding.onBlur}
      disabled={disabled}
      autoFocus={autoFocus}
      minDate={dateFromString(adapter, minDate ?? null) ?? undefined}
      maxDate={dateFromString(adapter, maxDate ?? null) ?? undefined}
      disablePast={disablePast}
      disableFuture={disableFuture}
      slotProps={pickerSlotProps(binding, labelledBy, fieldSize, {fieldRef, keyDown})}
    />
  );
}
