# API reference

Every export of `@vt-labs/form` and its three subpath entries, with props, options and
defaults. The JSDoc in the published `.d.ts` files is the authority; this file is the map. A
default is listed only where the source sets one. Where none is listed, the prop is unset
(or MUI's own default applies).

## Entries

| Import from             | Holds                                                             | Extra peer               |
| ----------------------- | ----------------------------------------------------------------- | ------------------------ |
| `@vt-labs/form`         | every light field, the form components, the core helpers          | none                     |
| `@vt-labs/form/pickers` | `DateField`, `DateTimeField`, `DateRangeField`, `TimePickerField` | `@mui/x-date-pickers` ^9 |
| `@vt-labs/form/phone`   | `PhoneField`                                                      | `mui-tel-input` ^11      |
| `@vt-labs/form/maps`    | `LocationSearchField`, `AddressField`, the places types           | none                     |

## Shared props

### `CommonFieldProps`

Every field takes these.

| Prop          | Type                  | Notes                                                                      |
| ------------- | --------------------- | -------------------------------------------------------------------------- |
| `label`       | `string`              | Required. Shown above the input and used as its accessible name.           |
| `description` | `string`              | Helper text under the input. An error replaces it while one shows.         |
| `required`    | `boolean`             | Marks the field and sets `aria-required`. Validation stays in your schema. |
| `tooltip`     | `string`              | Extra context behind an info button beside the label.                      |
| `disabled`    | `boolean`             |                                                                            |
| `autoFocus`   | `boolean`             |                                                                            |
| `size`        | `'small' \| 'medium'` | Wins over `FormConfigProvider`'s `size`. With neither, MUI's default.      |

### `Option<V extends string | number>`

`{value: V; label: string; disabled?: boolean; description?: string}`. Used by
`SelectField`, `RadioGroupField`, `SearchableSelectField` and `MultiSelectField`.

## Building a form

### `createAppForm({fieldComponents, formComponents})`

Wraps TanStack's `createFormHook` with the package's `fieldContext` and `formContext`, and
returns everything it returns. Call it once per app, at module level. The returned
`useAppForm` focuses the first invalid field when a submit fails, unless the form passes its
own `onSubmitInvalid`.

### `lazyField(load, fallback?)`

Returns a component that loads `load()` the first time it renders, inside `Suspense`.
`fallback` defaults to `null`. Call it at module level; inside a component it remounts the
field on every render.

### `useFieldContext`, `useFormContext`

The package's TanStack context pair. Fields registered through `createAppForm` read them. Use
them in your own field or form component.

### `FormConfigProvider`

| Prop          | Type                  | Notes                                                                          |
| ------------- | --------------------- | ------------------------------------------------------------------------------ |
| `labels`      | `Partial<FormLabels>` | Merged over `DEFAULT_FORM_LABELS`. Keep it stable (module level or `useMemo`). |
| `formatError` | `FormatError`         | Default: `(issue) => issue.message`. Keep it stable.                           |
| `size`        | `'small' \| 'medium'` | Size of every field below, and of `SubmitButton` and `CancelButton`.           |
| `children`    | `ReactNode`           | Required.                                                                      |

Without a provider, fields read `DEFAULT_FORM_LABELS` and the default `formatError`.

### `DEFAULT_FORM_LABELS`, `FormLabels`

Every word the package puts on screen by itself (button names, aria labels, helper lines,
file and number messages). Some keys are functions that take a value, such as
`numberRange` and `fileTooLarge`. The README's "Translation" section lists every key with its
English default.

### `FormatError`

`(issue: StandardSchemaV1Issue) => string`. Turns the first error of a touched field into the
sentence shown under it. A plain string error from a hand-written validator arrives as
`{message}`.

## Fields (`@vt-labs/form`)

Every field also takes `CommonFieldProps`.

| Field                    | Form value                                       |
| ------------------------ | ------------------------------------------------ |
| `TextField`, `TextArea`  | `string`                                         |
| `AutocompleteTextField`  | `string`                                         |
| `PasswordField`          | `string`                                         |
| `NumberField`            | `number \| null`                                 |
| `IntegerListField`       | `number[]`                                       |
| `DurationField`          | minutes, `number \| null`                        |
| `FileField`              | `File \| null`, or `File[]` with `multiple`      |
| `CheckboxField`          | `boolean`                                        |
| `SwitchField`            | `boolean`                                        |
| `SelectField`            | `V \| null`                                      |
| `RadioGroupField`        | `V \| null`                                      |
| `SearchableSelectField`  | `V \| null`                                      |
| `MultiSelectField`       | `V[]`                                            |
| `AsyncAutocompleteField` | the option `T \| null`, or `T[]` with `multiple` |

### `TextField`

| Prop           | Type                                              | Default  |
| -------------- | ------------------------------------------------- | -------- |
| `type`         | `'text' \| 'email' \| 'url' \| 'tel' \| 'search'` | `'text'` |
| `placeholder`  | `string`                                          |          |
| `autoComplete` | `string`                                          |          |
| `maxLength`    | `number`                                          |          |
| `multiline`    | `boolean`                                         |          |
| `minRows`      | `number`                                          |          |
| `maxRows`      | `number`                                          |          |

### `TextArea`

`TextFieldProps` without `multiline` and `type`. Always multiline, with `minRows` defaulting
to 3.

### `PasswordField`

| Prop           | Type                                   | Default              |
| -------------- | -------------------------------------- | -------------------- |
| `autoComplete` | `'current-password' \| 'new-password'` | `'current-password'` |

Has a show/hide button named by the `showPassword` and `hidePassword` labels. Use
`new-password` on sign-up and reset screens.

### `NumberField`

| Prop               | Type         | Default | Notes                                                      |
| ------------------ | ------------ | ------- | ---------------------------------------------------------- |
| `decimalSeparator` | `'.' \| ','` | `'.'`   | What the user types and sees. The value is a plain number. |
| `allowDecimals`    | `boolean`    | `true`  |                                                            |
| `placeholder`      | `string`     |         |                                                            |
| `unit`             | `string`     |         | Shown at the end of the input. Pass it translated.         |
| `min`, `max`       | `number`     |         | Where the arrow keys stop. Typing is not clamped.          |
| `step`             | `number`     | `1`     | How far `ArrowUp` and `ArrowDown` move the value.          |

With a bound or a `step` the role is `spinbutton`, otherwise `textbox`. Without a
`description`, the bounds show as the helper line (`numberRange`, `numberMin`, `numberMax`).

### `IntegerListField`

| Prop              | Type      | Default | Notes                                          |
| ----------------- | --------- | ------- | ---------------------------------------------- |
| `min`, `max`      | `number`  |         | An entry outside them stays as an error chip.  |
| `unit`            | `string`  |         | Shown on each chip. Pass it translated.        |
| `allowDuplicates` | `boolean` | `false` | When false, a repeat becomes an error chip.    |
| `sorted`          | `boolean` | `false` | When true, the list is sorted on every commit. |

An error chip never reaches the value, and blocks submit until fixed or removed.

### `DurationField`

| Prop         | Type     | Default | Notes                                                               |
| ------------ | -------- | ------- | ------------------------------------------------------------------- |
| `maxHours`   | `number` | `24`    | The largest hour offered. Capped at 24.                             |
| `minuteStep` | `number` | `15`    | The gap between minute options.                                     |
| `emptyLabel` | `string` |         | Adds a first Hours item that clears to `null`. Not when `required`. |

A stored value that is not one of the choices is kept and added to them.

### `FileField`

| Prop       | Type                                    | Default  | Notes                                                       |
| ---------- | --------------------------------------- | -------- | ----------------------------------------------------------- |
| `variant`  | `'file' \| 'photo'`                     | `'file'` | `photo`: a square button, then a preview.                   |
| `accept`   | `string`                                |          | `<input accept>` format. Unset means `image/*` for `photo`. |
| `maxBytes` | `number`                                |          | A larger file is refused with `fileTooLarge`.               |
| `multiple` | `boolean`                               | `false`  | File variant only. The value becomes `File[]`.              |
| `onEdit`   | `(file: File) => Promise<File \| null>` |          | Photo variant only. Adds an Edit button.                    |

The field never uploads. A refused file never reaches the value.

### `CheckboxField`, `SwitchField`

`CommonFieldProps` only. The label sits beside the control.

### `SelectField<V>`

| Prop          | Type                   | Notes                                                        |
| ------------- | ---------------------- | ------------------------------------------------------------ |
| `options`     | `readonly Option<V>[]` | Required.                                                    |
| `placeholder` | `string`               | Shown while nothing is chosen.                               |
| `emptyLabel`  | `string`               | When set, a first item reads this and clears back to `null`. |

### `RadioGroupField<V>`

| Prop      | Type                   | Notes                     |
| --------- | ---------------------- | ------------------------- |
| `options` | `readonly Option<V>[]` | Required.                 |
| `row`     | `boolean`              | Lays the radios in a row. |

### `SearchableSelectField<V>`

| Prop          | Type                   | Notes     |
| ------------- | ---------------------- | --------- |
| `options`     | `readonly Option<V>[]` | Required. |
| `placeholder` | `string`               |           |

### `AutocompleteTextField`

A text field that suggests. The user picks one of `options` or types anything else, and the
form holds the text either way, `''` when empty. Each keystroke sets the value; the user need
not press Enter. For a value that must be one of the options, use `SearchableSelectField`.

| Prop          | Type                | Notes                                              |
| ------------- | ------------------- | -------------------------------------------------- |
| `options`     | `readonly string[]` | Required. Suggestions, filtered as the user types. |
| `placeholder` | `string`            |                                                    |

### `MultiSelectField<V>`

| Prop          | Type                   | Notes                                          |
| ------------- | ---------------------- | ---------------------------------------------- |
| `options`     | `readonly Option<V>[]` | Required.                                      |
| `placeholder` | `string`               |                                                |
| `searchable`  | `boolean`              | Type to filter. Worth it past a dozen options. |

A stored value not in `options` is kept and shown as a chip labelled with the raw value.

### `AsyncAutocompleteField<T>`

| Prop             | Type                              | Default | Notes                                                         |
| ---------------- | --------------------------------- | ------- | ------------------------------------------------------------- |
| `loadOptions`    | `LoadOptions<T>`                  |         | Required. Abort on `signal`: a newer query replaced this one. |
| `getOptionValue` | `(option: T) => string \| number` |         | Required.                                                     |
| `getOptionLabel` | `(option: T) => string`           |         | Required.                                                     |
| `multiple`       | `boolean`                         | `false` | Stores `T[]` instead of `T \| null`.                          |
| `debounceMs`     | `number`                          | `300`   |                                                               |
| `minQueryLength` | `number`                          | `0`     | Characters typed before the first request.                    |
| `placeholder`    | `string`                          |         |                                                               |

### `LoadOptions<T>`

`(query: string, options: {signal: AbortSignal}) => Promise<readonly T[]>`. For caching, call
`queryClient.fetchQuery` inside it.

### `ControlledField<T>`

One of the package's fields outside a form, bound to a value the host holds: a list page's
filter bar, a toolbar's day picker. The child keeps its value shape, label, aria wiring and
size. Each `ControlledField` keeps a one-field form of its own, so it needs no `createAppForm`
and no form around it.

| Prop       | Type                                                | Notes                                                                                              |
| ---------- | --------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `value`    | `T`                                                 | Required. The field follows it, and shows it again after a change the host did not take.           |
| `onChange` | `(value: T, change: ControlledFieldChange) => void` | Required. Each value the user enters; never called for a change `value` made. See `isDraft` below. |
| `error`    | `string \| null`                                    | Shown under the field while set, through `formatError`, whatever the user types (an API refusal).  |
| `children` | `ReactNode`                                         | Required. One field, such as `<DateField label="Day" />`.                                          |

```tsx
<ControlledField value={day} onChange={setDay} error={refusal?.day}>
  <DateField label="Day" size="small" />
</ControlledField>
```

A date or time picker reports `null` both when the user clears it and while it shows an entry
it cannot hold yet: a half-typed year, or a date outside its min or max. `change.isDraft`
(`ControlledFieldChange`, exported as a type) tells them apart: `true` for the unreadable
entry, `false` for a clear and for every other field. The next readable entry is reported as
usual. A page that falls back to a default day on a clear waits out the draft:

```tsx
<ControlledField
  value={day}
  onChange={(next, {isDraft}) => {
    if (!isDraft) setDay(next ?? today);
  }}
>
  <DateField label="Day" size="small" />
</ControlledField>
```

The host is the source of truth, as for a controlled React input. After each change reported
with `isDraft: false`, the field shows `value` again if the host left it unchanged, so the
day above comes back on screen after a clear. A draft stays on screen, and the field keeps
focus. A host that should show the user's entry stores it, as `setDay` does.

## Form components (`@vt-labs/form`)

Register these as `formComponents` and render them inside `<form.AppForm>`.

### `SubmitButton`

| Prop              | Type                     | Default       | Notes                                    |
| ----------------- | ------------------------ | ------------- | ---------------------------------------- |
| `children`        | `ReactNode`              |               | Required.                                |
| `submittingLabel` | `ReactNode`              |               | Replaces the children while submit runs. |
| `variant`         | `ButtonProps['variant']` | `'contained'` |                                          |
| `fullWidth`       | `boolean`                |               |                                          |

Disabled only while submitting, never for an invalid form.

### `CancelButton`

| Prop       | Type                     | Default  | Notes                                                      |
| ---------- | ------------------------ | -------- | ---------------------------------------------------------- |
| `onCancel` | `() => void`             |          | Required.                                                  |
| `confirm`  | `() => Promise<boolean>` |          | Asked only when the form has edits. Bring your own dialog. |
| `children` | `ReactNode`              |          | Unset reads the `cancel` label.                            |
| `variant`  | `ButtonProps['variant']` | `'text'` |                                                            |

### `FormError`

No props. Shows the form-level message `applyServerErrors` set, through `formatError`.

## Server errors (`@vt-labs/form`)

### `applyServerErrors(form, errors)`

Puts a backend rejection on screen. `form` is any TanStack form API.

### `ServerErrors`

| Field    | Type                     | Notes                                                    |
| -------- | ------------------------ | -------------------------------------------------------- |
| `fields` | `Record<string, string>` | Keyed by TanStack field path (`email`, `items[0].name`). |
| `form`   | `string`                 | About the whole submission. `FormError` shows it.        |

A path with no mounted field joins the form message. A field's message clears when the user
edits that field.

## Your own field (`@vt-labs/form`)

### `useFieldBinding<T>(options?)`

Options: `required?: boolean`, and `expect?`, a `{test, description}` check that warns once
in development when the stored value has another shape. Returns a `FieldBinding<T>`.

### `FieldBinding<T>`

| Field                            | Notes                                                             |
| -------------------------------- | ----------------------------------------------------------------- |
| `name`, `formId`                 | The field path and the form's id.                                 |
| `inputId`, `labelId`, `helperId` | Ids from `useId`, for the input, the label and the helper row.    |
| `value`                          | The current value, typed `T`.                                     |
| `error`                          | The formatted first error, or `null` while none should show.      |
| `setValue(value)`                | Clears a server error, then sets the value.                       |
| `onBlur()`                       | Marks the field touched.                                          |
| `inputProps`                     | Spread on the element that takes focus (aria and `data-form-id`). |

### `FieldShell`

The label, helper and error layout every field uses. Takes `CommonFieldProps` without
`autoFocus`, plus:

| Prop       | Type                              | Default   | Notes                                                                      |
| ---------- | --------------------------------- | --------- | -------------------------------------------------------------------------- |
| `binding`  | part of `FieldBinding`            |           | Required: `inputId`, `labelId`, `helperId`, `error`.                       |
| `as`       | `'label' \| 'fieldset' \| 'bare'` | `'label'` | `fieldset` for a group of inputs, `bare` for a control with its own label. |
| `children` | `ReactNode`                       |           | Required.                                                                  |

## `@vt-labs/form/pickers`

Needs `@mui/x-date-pickers` and a `LocalizationProvider` above the form with your app's
adapter. The form value is a string whatever the adapter.

### `DateField`

Value: `'YYYY-MM-DD' | null`.

| Prop                 | Type      | Notes         |
| -------------------- | --------- | ------------- |
| `minDate`, `maxDate` | `string`  | `YYYY-MM-DD`. |
| `disablePast`        | `boolean` |               |
| `disableFuture`      | `boolean` |               |

### `DateTimeField`

Value: an ISO 8601 instant, as `Date.prototype.toISOString()` writes it
(`'2026-03-09T14:30:00.000Z'`), or `null`. The user picks a date and a time to the minute in the
browser's time zone; the form holds the UTC instant that stands for. A stored instant with an
offset (`'2026-03-09T15:30:00+01:00'`) is read too. A calendar day or a time with no zone is
not an instant: the field shows empty and warns.

| Prop                         | Type      | Notes                                            |
| ---------------------------- | --------- | ------------------------------------------------ |
| `minDateTime`, `maxDateTime` | `string`  | ISO 8601 instants.                               |
| `disablePast`                | `boolean` |                                                  |
| `disableFuture`              | `boolean` |                                                  |
| `ampm`                       | `boolean` | Passed to MUI. Unset follows the adapter locale. |
| `minutesStep`                | `number`  | Passed to MUI.                                   |

### `DateRangeField`, `DateRange`

Value: `DateRange`, `{start: string | null; end: string | null}`, each `YYYY-MM-DD`. Props:
`minDate` and `maxDate` (`YYYY-MM-DD`).

### `TimePickerField`

Value: `'HH:mm' | null`.

| Prop          | Type      | Notes                                            |
| ------------- | --------- | ------------------------------------------------ |
| `ampm`        | `boolean` | Passed to MUI. Unset follows the adapter locale. |
| `minutesStep` | `number`  | Passed to MUI.                                   |

## `@vt-labs/form/phone`

Needs `mui-tel-input`.

### `PhoneField`

Value: an E.164 `string`, or `null` when empty. It does not check that the number exists;
use `matchIsValidTel` from `mui-tel-input` in your schema.

| Prop                 | Type                   | Notes                                                            |
| -------------------- | ---------------------- | ---------------------------------------------------------------- |
| `defaultCountry`     | `MuiTelInputCountry`   | Shown before the user picks one. Unset, the input starts empty.  |
| `preferredCountries` | `MuiTelInputCountry[]` | Listed first in the country menu.                                |
| `placeholder`        | `string`               |                                                                  |
| `langOfCountryName`  | MUI Tel Input's type   | Language of the country names. Defaults to English.              |
| `getFlagElement`     | MUI Tel Input's type   | Renders flags yourself instead of loading them from flagcdn.com. |

## `@vt-labs/form/maps`

No extra peer. You load the geocoder (for Google, the Places library) yourself.

### `LocationSearchField`

Value: `Place | null`.

| Prop             | Type             | Default | Notes                                                          |
| ---------------- | ---------------- | ------- | -------------------------------------------------------------- |
| `provider`       | `PlacesProvider` |         | Required.                                                      |
| `placeholder`    | `string`         |         |                                                                |
| `minQueryLength` | `number`         | `3`     | Characters before the first request. Each request costs money. |
| `debounceMs`     | `number`         | `300`   |                                                                |

### `AddressField`

Value: `Address`. Start it from `EMPTY_ADDRESS`. A search box fills the parts, and each part
is an ordinary text field the user can correct. Each part is its own TanStack field at
`<name>.city` and so on, so a schema or server error on `address.city` shows under City.

| Prop                | Type             | Default | Notes                                |
| ------------------- | ---------------- | ------- | ------------------------------------ |
| `provider`          | `PlacesProvider` |         | Required.                            |
| `searchPlaceholder` | `string`         |         |                                      |
| `minQueryLength`    | `number`         | `3`     | Characters before the first request. |
| `debounceMs`        | `number`         | `300`   |                                      |

### `createGooglePlacesProvider(places, options?)`

A `PlacesProvider` on the Places API (New). `places` is the loaded Places library (typed as
`GooglePlaces`, the part of it the provider uses). `options` is `GooglePlacesOptions`:
`includedRegionCodes?`, up to 15 CLDR region codes. Create it once, at module level or in
`useMemo`.

### Types

| Export                | Shape                                                                                 |
| --------------------- | ------------------------------------------------------------------------------------- |
| `Place`               | `{id, label, lat, lng}`                                                               |
| `Address`             | `{line1, line2, city, region, postalCode, country}`, all strings                      |
| `EMPTY_ADDRESS`       | An `Address` with every part `''`. For `defaultValues`.                               |
| `PlaceSuggestion`     | `{id, label, secondary?}`                                                             |
| `ResolvedPlace`       | `Place` plus `address: Address`                                                       |
| `PlacesProvider`      | `newSession(): object`, `suggest(query, {signal, session})`, `resolve(id, {session})` |
| `GooglePlaces`        | The part of Google's Places library `createGooglePlacesProvider` reads.               |
| `GooglePlacesOptions` | `{includedRegionCodes?: readonly string[]}`                                           |
