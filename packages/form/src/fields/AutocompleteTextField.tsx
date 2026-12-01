import Autocomplete from '@mui/material/Autocomplete';

import {useFormConfig, useFieldSize} from '../config/FormConfigContext.js';
import {autocompleteText} from '../core/autocompleteText.js';
import {FieldShell} from '../core/FieldShell.js';
import {renderAutocompleteInput} from '../core/renderAutocompleteInput.js';
import type {CommonFieldProps} from '../core/types.js';
import {useFieldBinding} from '../core/useFieldBinding.js';
import {STRING} from '../core/valueChecks.js';

export interface AutocompleteTextFieldProps extends CommonFieldProps {
  /** Offered as the user types, filtered in the browser. Any other text is taken too. */
  readonly options: readonly string[];
  readonly placeholder?: string;
}

/**
 * A text field that suggests: the user picks one of `options` or types anything else, and the
 * form holds the text either way, as `TextField` does (`''` when empty). For a value that may
 * be new, such as a hardware revision or a tag. For a value that must be one of the options,
 * use `SearchableSelectField`.
 */
export function AutocompleteTextField({
  label,
  description,
  required,
  tooltip,
  disabled,
  autoFocus,
  size,
  options,
  placeholder,
}: Readonly<AutocompleteTextFieldProps>) {
  const binding = useFieldBinding<string>({required, expect: STRING});
  const fieldSize = useFieldSize(size);
  const {labels} = useFormConfig();
  // Another shape (already warned about) shows as empty: MUI's input text must be a string.
  const text = typeof binding.value === 'string' ? binding.value : '';

  return (
    <FieldShell
      binding={binding}
      label={label}
      description={description}
      required={required}
      tooltip={tooltip}
      disabled={disabled}
    >
      <Autocomplete<string, false, false, true>
        id={binding.inputId}
        freeSolo
        options={options}
        // The text is the value. Holding `null` while it is empty keeps MUI's clear button
        // hidden until there is something to clear.
        value={text === '' ? null : text}
        inputValue={text}
        onInputChange={(_event, next) => binding.setValue(next)}
        onChange={(_event, chosen) => binding.setValue(chosen ?? '')}
        onBlur={binding.onBlur}
        disabled={disabled}
        size={fieldSize}
        fullWidth
        {...autocompleteText(labels)}
        renderInput={(params) => renderAutocompleteInput(params, binding, {autoFocus, placeholder})}
      />
    </FieldShell>
  );
}
