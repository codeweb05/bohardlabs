# @vt-labs/form

MUI fields for [TanStack Form](https://tanstack.com/form), for admin and product forms in
apps on React 19 and MUI 9. Every field shows the same label, helper and error layout, reads
the same value shape, and wires the same aria attributes. Date, phone and address fields sit
behind their own entry points, so a sign-in form ships none of them.

## For coding agents

The package ships its reference in `node_modules/@vt-labs/form/docs/`: `api.md` (every export,
its props and defaults), `recipes.md` (task-shaped examples) and `gotchas.md` (peers, SSR,
labels). The JSDoc in the published `.d.ts` files is the authority where the two differ.

The likeliest mistakes:

- Importing `DateField`, `PhoneField` or `AddressField` from `@vt-labs/form`. They live in
  `/pickers`, `/phone` and `/maps`.
- Calling `createAppForm`, `lazyField` or `createGooglePlacesProvider` inside a component.
- Leaving out `LocalizationProvider` around the pickers.
- `''` for an empty choice (it is `null`), a `Date` in a date field (it is `'YYYY-MM-DD'`), or
  an `AddressField` not started from `EMPTY_ADDRESS`.
- Disabling `SubmitButton` for an invalid form, or treating `required` as validation.
- Hardcoding the package's own words instead of passing `labels` to `FormConfigProvider`.

## Install

The package has no `dependencies`; everything it uses is a peer, so your app's copy of React,
MUI and TanStack Form is the only copy in the bundle.

```sh
pnpm add @vt-labs/form @tanstack/react-form @mui/material @mui/icons-material @emotion/react @emotion/styled
pnpm add @mui/x-date-pickers date-fns   # for @vt-labs/form/pickers (or dayjs)
pnpm add mui-tel-input                  # for @vt-labs/form/phone
```

`@vt-labs/form/maps` needs no extra package. You load Google's Places library yourself.

| Entry                   | Holds                                                                | Extra peers              |
| ----------------------- | -------------------------------------------------------------------- | ------------------------ |
| `@vt-labs/form`         | every light field, the form components, `createAppForm`, `lazyField` | none                     |
| `@vt-labs/form/pickers` | `DateField`, `DateTimeField`, `TimePickerField`, `DateRangeField`    | `@mui/x-date-pickers` ^9 |
| `@vt-labs/form/phone`   | `PhoneField`                                                         | `mui-tel-input` ^11      |
| `@vt-labs/form/maps`    | `LocationSearchField`, `AddressField`, `createGooglePlacesProvider`  | none                     |

## A form

Build your form hook once per app, at module level, and register only the fields that app
uses. Every registered component is in the bundle.

```tsx
import Stack from '@mui/material/Stack';
import {applyServerErrors, createAppForm, FormError, PasswordField, SubmitButton, TextField} from '@vt-labs/form';
import {z} from 'zod';

const {useAppForm} = createAppForm({
  fieldComponents: {TextField, PasswordField},
  formComponents: {SubmitButton, FormError},
});

const signInSchema = z.object({
  email: z.email('Enter a valid email address'),
  password: z.string().min(1, 'Enter your password'),
});

type Credentials = z.infer<typeof signInSchema>;

export function SignIn({signIn}: {readonly signIn: (credentials: Credentials) => Promise<void>}) {
  const form = useAppForm({
    defaultValues: {email: '', password: ''},
    validators: {onSubmit: signInSchema},
    onSubmit: async ({value, formApi}) => {
      try {
        await signIn(value);
      } catch {
        applyServerErrors(formApi, {form: 'That email and password do not match.'});
      }
    },
  });

  return (
    <Stack
      component="form"
      spacing={1}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <form.AppField name="email">
        {(field) => <field.TextField label="Email" type="email" autoComplete="email" required />}
      </form.AppField>
      <form.AppField name="password">{(field) => <field.PasswordField label="Password" required />}</form.AppField>
      <form.AppForm>
        <form.FormError />
        <form.SubmitButton submittingLabel="Signing in…">Sign in</form.SubmitButton>
      </form.AppForm>
    </Stack>
  );
}
```

A failed submit focuses the first invalid field. Pass your own `onSubmitInvalid` to replace
that. `SubmitButton` is never disabled for an invalid form: pressing it is how the user gets
every error shown.

An error shows once the field is touched. Only the first one shows.

## Value shapes

A field reads and writes one shape. An empty single choice is `null`, never `''`.

| Field                                    | Form value                                         |
| ---------------------------------------- | -------------------------------------------------- |
| `TextField`, `TextArea`, `PasswordField` | `string`                                           |
| `AutocompleteTextField`                  | `string`: any text; the options only suggest       |
| `NumberField`                            | `number \| null`                                   |
| `IntegerListField`                       | `number[]`                                         |
| `FileField`                              | `File \| null`, or `File[]` with `multiple`        |
| `CheckboxField`, `SwitchField`           | `boolean`                                          |
| `SelectField`, `SearchableSelectField`   | `V \| null` (an option's `value`)                  |
| `RadioGroupField`                        | `V \| null`                                        |
| `MultiSelectField`                       | `V[]`                                              |
| `AsyncAutocompleteField`                 | the option `T \| null`, or `T[]` with `multiple`   |
| `DurationField`                          | minutes, `number \| null`                          |
| `DateField` (`/pickers`)                 | `'YYYY-MM-DD' \| null`                             |
| `DateTimeField` (`/pickers`)             | ISO instant `string \| null` (`'…T14:30:00.000Z'`) |
| `TimePickerField` (`/pickers`)           | `'HH:mm' \| null`                                  |
| `DateRangeField` (`/pickers`)            | `{start: string \| null; end: string \| null}`     |
| `PhoneField` (`/phone`)                  | E.164 `string \| null` (`'+4930123456'`)           |
| `LocationSearchField` (`/maps`)          | `Place \| null` (`{id, label, lat, lng}`)          |
| `AddressField` (`/maps`)                 | `Address`; start from `EMPTY_ADDRESS`              |

In development, a field that finds another shape in the form warns once in the console and
names the field. `AsyncAutocompleteField` is the exception: its option type is yours.

`MultiSelectField` and `DurationField` keep and show a stored value that is not in their
choices. `MultiSelectField` shows it as a chip labelled with the raw value and keeps it in the
array when the user picks something else, and `DurationField` adds it to its choices.
`SelectField`, `RadioGroupField` and `SearchableSelectField` leave such a value in the form but
show the field as blank.

## Numbers

`NumberField` takes a `unit`, shown at the end of the input, and `min`, `max` and `step`.
The bounds are announced (`aria-valuemin`, `aria-valuemax`) and shown as the helper line when
the field has no `description`. `ArrowUp` and `ArrowDown` move the value by `step` (default 1)
and stop at the bounds. Typing is never clamped: reject an out-of-range value in your schema,
which stays the one place a value fails.

```tsx
<form.AppField name="gracePeriod">
  {(field) => <field.NumberField label="Grace period" unit="minutes" min={5} max={120} step={5} />}
</form.AppField>
```

With a bound or a `step` the input's role is `spinbutton`; without one it stays a `textbox`.

`IntegerListField` holds a list of whole numbers, such as reminder offsets, as chips. Comma,
`Enter` or leaving the field commits the typed entry, and a pasted "15, 30, 60" becomes three
chips. `Backspace` in the empty input removes the last chip. An entry that is not a whole
number, falls outside `min` and `max`, or repeats one already there (unless
`allowDuplicates`) stays on screen as an error chip. It never reaches the value, and the field
shows its message and blocks submit until the user fixes or removes it. `sorted` orders the
list on every commit; `unit` labels each chip.

```tsx
<form.AppField name="reminders">
  {(field) => <field.IntegerListField label="Reminder offsets" unit="min" min={5} max={1440} sorted />}
</form.AppField>
```

## Files and photos

`FileField` holds what the user chose as a `File` (or `File[]` with `multiple`). It never
uploads: send the file from your submit handler. The user picks with the button or drops a
file on the field. `accept` (the `<input accept>` format) and `maxBytes` are checked on the
way in, and a refused file never reaches the value. The field shows why instead, through the
`fileTooLarge` and `fileWrongType` labels. Say what the field takes in `description`; it is
not built in.

```tsx
<form.AppField name="certificate">
  {(field) => (
    <field.FileField
      label="Insurance certificate"
      description="PDF or PNG, up to 5 MB"
      accept=".pdf,image/png"
      maxBytes={5_000_000}
    />
  )}
</form.AppField>
```

With a file chosen, the field shows its name and size with Replace and remove buttons. With
`multiple`, each choice adds to the list and each file has its own remove button.

`variant="photo"` shows a square button, then a preview of the image with Replace and Remove.
`accept` defaults to `image/*` there, and `multiple` does not apply. Pass `onEdit` to add an
Edit button: it receives the current file and resolves the edited one, or `null` to keep it.
The edited file goes through `accept` and `maxBytes` again. That is how
`@vt-labs/image-editor` plugs in, without the form package depending on it:

```tsx
import {ImageEditor} from '@vt-labs/image-editor';
import {useState} from 'react';

function usePhotoEditor() {
  const [editing, setEditing] = useState<{file: File; done: (file: File | null) => void} | null>(null);
  const onEdit = (file: File) => new Promise<File | null>((done) => setEditing({file, done}));
  const close = (file: File | null) => {
    editing?.done(file);
    setEditing(null);
  };
  const editor = (
    <ImageEditor
      open={editing !== null}
      source={editing?.file ?? null}
      onClose={() => close(null)}
      onApply={({file}) => close(file)}
    />
  );
  return {onEdit, editor};
}

// in the form
const {onEdit, editor} = usePhotoEditor();
<form.AppField name="storePhoto">
  {(field) => <field.FileField variant="photo" label="Store photo" maxBytes={5_000_000} onEdit={onEdit} />}
</form.AppField>;
{
  editor;
}
```

## Dense forms

Every field takes `size: 'small' | 'medium'`. For a side panel or a dialog, set it once on
`FormConfigProvider` and every field below follows, along with `SubmitButton` and
`CancelButton`:

```tsx
<FormConfigProvider size="small">
  <BookingPanel />
</FormConfigProvider>
```

A field's own `size` wins over the provider's. With neither, MUI's default applies, so a
theme that sets `defaultProps.size` still works.

## A field outside a form

A filter bar holds its values in the page's state or its URL, not in a form. Wrap one of the
package's fields in `ControlledField` and give it the value, an `onChange` and, when the API
refuses the filter, an `error`:

```tsx
import {ControlledField, SelectField} from '@vt-labs/form';
import {DateField} from '@vt-labs/form/pickers';

<ControlledField value={status} onChange={setStatus}>
  <SelectField label="Status" options={STATUSES} emptyLabel="All" size="small" />
</ControlledField>
<ControlledField value={day} onChange={setDay} error={refusal?.day}>
  <DateField label="Day" size="small" />
</ControlledField>;
```

The field holds the same shape it does in a form (`DateField` gives `'YYYY-MM-DD' | null`).
`onChange` reports what the user enters, never a value the page set, so resetting a filter
from outside does not loop back.

## Heavy fields

`createAppForm` needs a component for every field up front. `lazyField` hands it a small stub,
and the real module loads the first time the field renders:

```tsx
import {createAppForm, lazyField, SubmitButton, TextField} from '@vt-labs/form';

const DateField = lazyField(() => import('@vt-labs/form/pickers').then((m) => m.DateField));
const PhoneField = lazyField(() => import('@vt-labs/form/phone').then((m) => m.PhoneField));

export const {useAppForm} = createAppForm({
  fieldComponents: {TextField, DateField, PhoneField},
  formComponents: {SubmitButton},
});
```

Call `lazyField` at module level. Inside a component it makes a new lazy component on every
render, and the field remounts each time. A second argument sets the Suspense fallback
(nothing by default).

The pickers bring no date library. Mount `LocalizationProvider` once, with the adapter your
app already uses:

```tsx
import {AdapterDateFns} from '@mui/x-date-pickers/AdapterDateFns';
import {LocalizationProvider} from '@mui/x-date-pickers/LocalizationProvider';
import type {ReactNode} from 'react';

export function Providers({children}: {readonly children: ReactNode}) {
  return <LocalizationProvider dateAdapter={AdapterDateFns}>{children}</LocalizationProvider>;
}
```

The form value stays a plain string whatever the adapter.

## Phone validation

`PhoneField` stores E.164, or `null` when the number is empty. It does not check that the
number exists. For that, refine the schema:

```ts
import {matchIsValidTel} from 'mui-tel-input';
import {z} from 'zod';

export const contactSchema = z.object({
  phone: z
    .string()
    .nullable()
    .refine((value) => value === null || matchIsValidTel(value), 'Enter a valid number'),
});
```

`matchIsValidTel` loads libphonenumber's metadata into whatever chunk the schema lives in. If
that schema sits in your main bundle, so does the metadata.

Flags load from flagcdn.com by default. Pass `getFlagElement` to serve them yourself, for
example under a strict CSP or to avoid the third-party request. Country names follow
`langOfCountryName`:

```tsx
import {PhoneField} from '@vt-labs/form/phone';

<PhoneField
  label="Phone"
  langOfCountryName="de"
  getFlagElement={(isoCode) => <span className={`flag flag-${isoCode.toLowerCase()}`} />}
/>;
```

## Maps

`LocationSearchField` stores a point, `AddressField` stores an address, and both search
through a `PlacesProvider`. `createGooglePlacesProvider` is one, on the Places API (New).
Load the Places library yourself (the package ships no script loader) and create the
provider once, at module level or in `useMemo`:

```tsx
import Stack from '@mui/material/Stack';
import {createAppForm, SubmitButton} from '@vt-labs/form';
import {AddressField, createGooglePlacesProvider, EMPTY_ADDRESS, LocationSearchField} from '@vt-labs/form/maps';
import type {Place} from '@vt-labs/form/maps';

const {useAppForm} = createAppForm({
  fieldComponents: {LocationSearchField, AddressField},
  formComponents: {SubmitButton},
});

// Once per page load. This module needs the Maps JavaScript API bootstrap on the page.
const places = (await google.maps.importLibrary('places')) as google.maps.PlacesLibrary;
const provider = createGooglePlacesProvider(places, {includedRegionCodes: ['de', 'at']});

export function PickupForm() {
  const form = useAppForm({defaultValues: {pickup: null as Place | null, billing: EMPTY_ADDRESS}});

  return (
    <Stack spacing={2}>
      <form.AppField name="pickup">
        {(field) => <field.LocationSearchField label="Pickup point" provider={provider} />}
      </form.AppField>
      <form.AppField name="billing">
        {(field) => <field.AddressField label="Billing address" provider={provider} required />}
      </form.AppField>
    </Stack>
  );
}
```

Importing the provider or `EMPTY_ADDRESS` from `@vt-labs/form/maps` loads that entry, so the
fields are imported directly here. `lazyField` would save nothing. It keeps the maps code out of
the initial load only when the module that calls `createAppForm` imports nothing from
`@vt-labs/form/maps` at runtime: the provider is created in a lazily loaded module and passed
down as a prop, or it is your own `PlacesProvider`, whose type import costs nothing.

Google bills autocomplete by session: the keystrokes of one search and the pick that ends it
are one charge. A new provider on every render starts a new session each time and drops the
predictions a pick is resolved through, so never create one in a render body without
`useMemo`.

`PlacesProvider` is the seam. Implement its three methods (`newSession`, `suggest`,
`resolve`) to use another geocoder, or to test a form without a network.

## Translation

Field text (labels, placeholders, descriptions) is always a prop. The words the package puts
on screen itself come from `FormConfigProvider`, and so does the sentence under an invalid
field:

```tsx
import {FormConfigProvider} from '@vt-labs/form';
import type {FormatError, FormLabels} from '@vt-labs/form';
import type {ReactNode} from 'react';

const labels: Partial<FormLabels> = {showPassword: 'Passwort anzeigen', hidePassword: 'Passwort verbergen'};
const messages: Record<string, string> = {'Enter a valid email address': 'Gib eine gültige E-Mail-Adresse ein'};
const formatError: FormatError = (issue) => messages[issue.message] ?? issue.message;

export function FormTranslations({children}: {readonly children: ReactNode}) {
  return (
    <FormConfigProvider labels={labels} formatError={formatError}>
      {children}
    </FormConfigProvider>
  );
}
```

`formatError` receives a Standard Schema issue. A plain string error from a hand-written
validator arrives as `{message}`. Keep `labels` and `formatError` stable (module level or
`useMemo`) so the provider does not rebuild its value on every render.

Every key of `DEFAULT_FORM_LABELS`, with its English default. The `number*`, `integerList*`,
`removeEntry`, `removeFile`, `fileSize`, `fileTooLarge` and `fileWrongType` keys are functions
that take the bounds, the entry or the file, so a translation can format them:

| Key                     | Default                                         | Where                                         |
| ----------------------- | ----------------------------------------------- | --------------------------------------------- |
| `showPassword`          | Show password                                   | `PasswordField` toggle, password hidden       |
| `hidePassword`          | Hide password                                   | `PasswordField` toggle, password visible      |
| `moreInfo`              | More information                                | the info button beside a label with `tooltip` |
| `hours`                 | Hours                                           | `DurationField`                               |
| `minutes`               | Minutes                                         | `DurationField`                               |
| `cancel`                | Cancel                                          | `CancelButton` with no children               |
| `noOptions`             | No options                                      | autocomplete fields                           |
| `loading`               | Loading…                                        | autocomplete fields                           |
| `loadFailed`            | Could not load options                          | autocomplete fields                           |
| `clear`                 | Clear                                           | autocomplete fields                           |
| `open`                  | Open                                            | autocomplete fields                           |
| `close`                 | Close                                           | autocomplete fields                           |
| `rangeStart`            | Start                                           | `DateRangeField`                              |
| `rangeEnd`              | End                                             | `DateRangeField`                              |
| `selectCountry`         | Select country                                  | `PhoneField` country button                   |
| `placeLookupFailed`     | Could not look up that place                    | maps fields, when a pick cannot be resolved   |
| `searchAddress`         | Search for an address                           | `AddressField` search box                     |
| `addressLine1`          | Address line 1                                  | `AddressField`                                |
| `addressLine2`          | Address line 2                                  | `AddressField`                                |
| `city`                  | City                                            | `AddressField`                                |
| `region`                | State or region                                 | `AddressField`                                |
| `postalCode`            | Postal code                                     | `AddressField`                                |
| `country`               | Country code                                    | `AddressField`                                |
| `numberRange`           | Between {min} and {max}                         | `NumberField` with `min` and `max`            |
| `numberMin`             | At least {min}                                  | `NumberField` with only `min`                 |
| `numberMax`             | At most {max}                                   | `NumberField` with only `max`                 |
| `integerListInvalid`    | {entry} is not a whole number                   | `IntegerListField` error chip                 |
| `integerListDuplicate`  | {entry} is already in the list                  | `IntegerListField` error chip                 |
| `integerListOutOfRange` | {entry} is not between {min} and {max}          | `IntegerListField` error chip                 |
| `removeEntry`           | Remove {entry}                                  | `IntegerListField` chip's accessible name     |
| `chooseFile`            | Choose file                                     | `FileField` button, nothing chosen            |
| `dropFile`              | or drop it here                                 | beside the `FileField` button                 |
| `replaceFile`           | Replace                                         | `FileField` with a file chosen                |
| `removeFile`            | Remove {name}                                   | `FileField` remove button's accessible name   |
| `choosePhoto`           | Add photo                                       | `FileField` photo button, nothing chosen      |
| `editPhoto`             | Edit photo                                      | over the photo preview, with `onEdit`         |
| `replacePhoto`          | Replace photo                                   | over the photo preview                        |
| `removePhoto`           | Remove photo                                    | over the photo preview                        |
| `fileSize`              | 1.2 MB, 840 KB, 512 B                           | a chosen file's size                          |
| `fileTooLarge`          | “{name}” is {size}. The limit is {limit}.       | `FileField`, a file over `maxBytes`           |
| `fileWrongType`         | “{name}” is not a file type this field accepts. | `FileField`, a file `accept` refuses          |

## Server errors

Turning a response body into `{fields, form}` is your job; the package knows no response
format. Then:

```ts
import type {AnyFormApi} from '@tanstack/react-form';
import {applyServerErrors} from '@vt-labs/form';

export function showSaveError(form: AnyFormApi) {
  applyServerErrors(form, {
    fields: {email: 'Already invited', 'address.zip': 'Unknown postal code'},
    form: 'Nothing was saved.',
  });
}
```

- A path with a mounted field shows its message under that field, touched or not.
- A path with no mounted field joins the form-level message, so it still reaches the user.
  `FormError` shows that message.
- The message stays until the user edits that field. What else happens depends on where
  the field's validation lives:
  - A field validated only by the form's `validators`, as in the quick start, or not at
    all: the message blocks the submit. Clicking Submit again moves focus to the field and
    sends nothing until the user edits it.
  - A field with its own `validators`: a blur or the next submit clears the message, and
    that submit goes through with the same value.

## Recipe: a select whose options come from a query

`SelectField` takes a plain `options` array, so any data hook can feed it. With TanStack
Query, disable the field and say so in `description` while the options load or fail:

```tsx
import {useQuery} from '@tanstack/react-query';
import {SelectField} from '@vt-labs/form';
import type {Option} from '@vt-labs/form';

declare function fetchTeams(): Promise<{id: string; name: string}[]>;

export function TeamSelect() {
  const teams = useQuery({
    queryKey: ['teams'],
    queryFn: fetchTeams,
    select: (rows): Option<string>[] => rows.map((row) => ({value: row.id, label: row.name})),
  });

  let description: string | undefined;
  if (teams.isPending) description = 'Loading teams…';
  else if (teams.isError) description = 'Could not load teams. Reload to try again.';

  return (
    <SelectField
      label="Team"
      options={teams.data ?? []}
      placeholder="Pick a team"
      disabled={teams.isPending || teams.isError}
      description={description}
    />
  );
}
```

Render it inside `form.AppField` as you would any field (`{() => <TeamSelect />}`). An edit
form's saved value survives the wait: the select shows it once its option arrives. A
validation error replaces `description` while it shows. The package does not depend on
TanStack Query; the story "Form/Recipes/Select fed by a query" runs the same component on a
fake hook.

For a list too long to load at once, use `AsyncAutocompleteField`, which searches as the user
types and aborts the request a newer query replaces.

## Your own field

`useFieldBinding` and `FieldShell` are what the built-in fields use. A field built on them gets
the same ids, error rule, server-error clearing and layout:

```tsx
import MuiTextField from '@mui/material/TextField';
import {FieldShell, useFieldBinding} from '@vt-labs/form';
import type {CommonFieldProps} from '@vt-labs/form';

export function SlugField({label, description, required, disabled}: CommonFieldProps) {
  const binding = useFieldBinding<string>({required});
  return (
    <FieldShell binding={binding} label={label} description={description} required={required} disabled={disabled}>
      <MuiTextField
        id={binding.inputId}
        value={binding.value}
        onChange={(event) => binding.setValue(event.target.value.toLowerCase().replaceAll(/[^a-z0-9]+/g, '-'))}
        onBlur={binding.onBlur}
        error={binding.error !== null}
        disabled={disabled}
        fullWidth
        slotProps={{htmlInput: binding.inputProps}}
      />
    </FieldShell>
  );
}
```

Register it in `createAppForm` beside the built-in ones. `FieldShell`'s `as` prop takes
`'fieldset'` for a group of inputs and `'bare'` for a control that renders its own label.
