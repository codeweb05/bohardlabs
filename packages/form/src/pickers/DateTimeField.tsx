import {DateTimePicker} from '@mui/x-date-pickers/DateTimePicker';
import {usePickerAdapter} from '@mui/x-date-pickers/hooks';

import {useFieldSize} from '../config/FormConfigContext.js';
import {LabelledByShell} from '../core/LabelledByShell.js';
import type {CommonFieldProps} from '../core/types.js';
import {useFieldBinding} from '../core/useFieldBinding.js';
import type {ValueExpectation} from '../core/valueChecks.js';
import {instantFromString, instantToString, isInstantString} from './dateStrings.js';
import {pickerSlotProps} from './pickerSlotProps.js';
import {usePickerDraft} from './usePickerDraft.js';

export interface DateTimeFieldProps extends CommonFieldProps {
  /** The earliest instant to accept, as an ISO 8601 string. */
  readonly minDateTime?: string;
  /** The latest instant to accept, as an ISO 8601 string. */
  readonly maxDateTime?: string;
  readonly disablePast?: boolean;
  readonly disableFuture?: boolean;
  /** 12-hour clock. Defaults to the adapter locale's choice. */
  readonly ampm?: boolean;
  readonly minutesStep?: number;
}

const NULLABLE_INSTANT_STRING: ValueExpectation = {
  test: (value) => value === null || isInstantString(value),
  description: "an ISO 8601 instant such as '2026-03-09T14:30:00.000Z', or null",
};

/**
 * A date and a time to the minute, for a moment rather than a calendar day: a log filter's
 * From and To, an appointment. The user picks in the browser's time zone, and the form holds
 * the instant that stands for, as `toISOString()` writes it (`'2026-03-09T14:30:00.000Z'`),
 * or null. A stored instant with an offset is read too, and shown in local time. Laid out
 * like `DateField`; see its comment.
 */
export function DateTimeField({
  label,
  description,
  required,
  tooltip,
  disabled,
  autoFocus,
  size,
  minDateTime,
  maxDateTime,
  disablePast,
  disableFuture,
  ampm,
  minutesStep,
}: Readonly<DateTimeFieldProps>) {
  const binding = useFieldBinding<string | null>({required, expect: NULLABLE_INSTANT_STRING});
  const fieldSize = useFieldSize(size);
  const adapter = usePickerAdapter();
  const {draft, change, settle, fieldRef, keyDown} = usePickerDraft(
    binding.value ?? null,
    instantFromString,
    instantToString,
    binding.setValue,
  );

  return (
    <LabelledByShell
      binding={binding}
      label={label}
      description={description}
      required={required}
      tooltip={tooltip}
      disabled={disabled}
    >
      <DateTimePicker
        value={draft}
        onChange={change}
        onError={settle}
        onClose={binding.onBlur}
        disabled={disabled}
        autoFocus={autoFocus}
        minDateTime={instantFromString(adapter, minDateTime ?? null) ?? undefined}
        maxDateTime={instantFromString(adapter, maxDateTime ?? null) ?? undefined}
        disablePast={disablePast}
        disableFuture={disableFuture}
        ampm={ampm}
        minutesStep={minutesStep}
        slotProps={pickerSlotProps(binding, binding.labelId, fieldSize, {fieldRef, keyDown})}
      />
    </LabelledByShell>
  );
}
