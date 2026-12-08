# @vt-labs/form

## 0.5.0

### Minor Changes

- 4ddf24b: `ControlledField` now treats the host's `value` as the source of truth, as a controlled React input does. After a change it reports with `isDraft: false`, the field shows `value` again if the host left it unchanged. Before, it kept showing the user's entry: a filter that maps a cleared day back to its default left the picker blank while the page still used the default, and now the default day comes back. A draft (`isDraft: true`, a half-typed date) stays on screen, and the field keeps focus. A host that stores every value it is given, such as `onChange={setDay}`, sees no change. A host that ignores some non-draft changes, or stores them later (after a debounce or an await), now sees the field return to `value` until it does.

### Patch Changes

- 8d5c767: Under `ControlledField`, a date or time picker (`DateField`, `DateTimeField`, `TimePickerField`, and each end of `DateRangeField`) no longer reports a clear when the user deletes one part of a full date, such as the day. MUI hands over `null` there while the other parts stay on screen, and `onChange` now gets `{isDraft: true}` for it. Only a picker left with every part empty reports `{isDraft: false}`, including when the user deletes the parts one by one.

## 0.4.0

### Minor Changes

- cf1f34e: `ControlledField`'s `onChange` now gets a second argument, `{isDraft}`, so a host can tell a cleared date or time picker from one the user is still typing into. Both still report `null`, as before. `isDraft` is `true` when the null stands for an entry the picker cannot hold yet (a half-typed year, or a date outside its min or max) and `false` for a clear and for every non-picker field. A filter that falls back to a default day on a clear can now write `onChange={(next, {isDraft}) => { if (!isDraft) setDay(next ?? today); }}` instead of ignoring every `null`. Existing one-argument handlers keep working unchanged. The new `ControlledFieldChange` type is exported from the root entry.

## 0.3.0

### Minor Changes

- e7ae9f5: Add `AutocompleteTextField`: a text field that suggests. The user picks one of `options` (a `string[]`) or types anything else, and the form holds the text either way, `''` when empty. For a value that must be one of the options, `SearchableSelectField` remains the field.
- 227e750: Add `ControlledField`, to use one of the package's fields outside a form, bound to a `value` and an `onChange` the host holds, as a filter bar does. The field keeps its value shape, label, aria wiring and size. `onChange` reports each value the user enters and is never called for a change `value` made; `error` shows under the field while the host passes it, through `formatError`.
- a9b68b4: Add `DateTimeField` to `@vt-labs/form/pickers`: a date and a time to the minute, picked in the browser's time zone and held in the form as an ISO 8601 instant (`toISOString()`) or `null`. Takes `minDateTime`, `maxDateTime`, `disablePast`, `disableFuture`, `ampm` and `minutesStep`.

## 0.2.1

### Patch Changes

- 52f6598: The package now ships a `docs/` folder next to `dist/`: `api.md` lists every export of the root, `/pickers`, `/phone` and `/maps` entries with its props and defaults, `recipes.md` has task-shaped examples, and `gotchas.md` covers peers, SSR, translation and the usual mistakes. The README points to it in a new "For coding agents" section. Prop doc comments now carry `@defaultValue` where the component sets one, so your editor shows the default on hover. No runtime change.

## 0.2.0

### Minor Changes

- 5651a97: New `FileField` for a file or a photo, held in the form as a `File` (or `File[]` with `multiple`). The user chooses with a button or drops a file on the field. `accept` and `maxBytes` are checked on the way in: a refused file never reaches the value, and the field says why through the new `fileTooLarge` and `fileWrongType` labels. `variant="photo"` shows a square preview with Replace and Remove, and `onEdit` adds an Edit button that hands the current file to your editor (such as `@vt-labs/image-editor`) and keeps the file it resolves, or the original on `null`. The field never uploads; send the file from your submit handler. Other new labels: `chooseFile`, `dropFile`, `replaceFile`, `removeFile`, `choosePhoto`, `editPhoto`, `replacePhoto`, `removePhoto` and `fileSize`. A refused file shows its message without blocking submit, since the value still holds only what was accepted.
- bc8666f: New `IntegerListField` for a list of whole numbers held as `number[]`, such as reminder offsets. Comma, `Enter` or blur commits an entry as a chip, a pasted "15, 30, 60" becomes three chips, and it takes `min`, `max`, `unit`, `allowDuplicates` and `sorted`. An entry that is not a whole number, is out of range or repeats stays on screen as an error chip, is kept out of the value, and blocks submit until it is fixed or removed. New labels: `integerListInvalid`, `integerListDuplicate`, `integerListOutOfRange` and `removeEntry`.
- 4731da2: `NumberField` takes `unit`, `min`, `max` and `step`. The unit shows at the end of the input, the range shows as the helper line when there is no `description` (new `numberRange`, `numberMin` and `numberMax` labels), and the arrow keys step the value and stop at the bounds. Typing is not clamped, so the schema still rejects an out-of-range value. With a bound or a `step` the input's role is `spinbutton`; without one it stays a `textbox`, as before.
- 32c2e74: Every field takes `size: 'small' | 'medium'`, and `FormConfigProvider` takes a `size` that every field below it follows, along with `SubmitButton` and `CancelButton`. A field's own `size` wins; with neither, MUI's default applies as before.

## 0.1.1

### Patch Changes

- 56c5ae4: Fixes found by a critical pass over the fields. No prop or default changed.

  - `SearchableSelectField` and `MultiSelectField` keep the text being typed when the parent
    re-renders with an `options` array built inline. The search box used to clear itself.
  - Focus after a failed submit skips an invalid field that is disabled or hidden and lands on
    the next one that can take it.
  - `CancelButton` asks its `confirm` once when clicked twice, and treats a `confirm` that
    rejects as "stay".
  - Async fields do not call `loadOptions` for a query that is only spaces.
  - An empty `description` keeps the helper line's height, so the field does not jump.
  - `AddressField` clears a server error on the address as soon as one of its parts is edited.
  - `LocationSearchField` and `AddressField`: typing after picking a place no longer has the
    typed text overwritten when the place lookup comes back.

## 0.1.0

The first stable release, on the `latest` tag. `0.1.0-next.0` was never published; this
version is the same package with these changes on top.

### Minor Changes

- `DurationField` takes an `emptyLabel` prop. When the field is not required, the Hours list
  offers it as a choice that clears the value.

### Patch Changes

- `NumberField` stores `null` for `NaN` and `Infinity`, and `NumberField` and `DurationField`
  show them as empty.
- `NumberField`, `PhoneField` and the date, time and date-range pickers drop a half-typed entry
  on `form.reset()`.
- The pickers keep a typed draft only while it is still the text the user entered, and
  `DateRangeField` reads and writes each end on its own.
- `MultiSelectField` keeps a stored value that is missing from `options` as a chip, lists each
  value once, and keeps a selected value when `options` change.
- `AsyncAutocompleteField` keeps the typed text with `multiple`, and lists the stored item only
  when it matches the query or the query is shorter than `minQueryLength`.
- `SelectField` can select an option whose value is `''`.
- `useAsyncOptions` reports a loader that throws synchronously as a failed load.
- `AddressField` clears server errors on the parts a pick replaces, and a lookup that resolves
  after the field unmounts writes nothing.
- Type declarations no longer point at source files that are not in the package.

## 0.1.0-next.0

### Minor Changes

- 8c1230e: First version of `@vt-labs/form`: MUI fields for TanStack Form. Text, password, number, select, searchable and multi select, radio, checkbox, switch, duration and async autocomplete fields in the main entry, with submit, cancel and form-error components and server-error mapping. Date, time and date-range pickers in `@vt-labs/form/pickers`, a phone field in `@vt-labs/form/phone`, and location and address fields with a Google Places provider in `@vt-labs/form/maps`.
