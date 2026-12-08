# Recipes

Task-shaped examples, each taken from a story in the package's Storybook (named under each
heading). They assume a form hook built once at module level:

```tsx
const {useAppForm} = createAppForm({fieldComponents: {/* the fields you use */}, formComponents: {/* … */}});
```

Every field reads its form through context, so it renders inside `form.AppField`. The README
covers a sign-in form, phone validation, maps, file and photo fields, translation and a
select fed by TanStack Query; they are not repeated here.

## Show a backend's rejection under the right field

Story: "Form/Actions and server errors".

```tsx
import Stack from '@mui/material/Stack';
import {applyServerErrors, CancelButton, createAppForm, FormError, SubmitButton, TextField} from '@vt-labs/form';

const {useAppForm} = createAppForm({
  fieldComponents: {TextField},
  formComponents: {SubmitButton, CancelButton, FormError},
});

export function Invite({onCancel}: {readonly onCancel: () => void}) {
  const form = useAppForm({
    defaultValues: {email: ''},
    validators: {onSubmit: ({value}) => (value.email ? undefined : {fields: {email: 'Enter an email address'}})},
    onSubmit: async ({formApi}) => {
      // Map your API's error body to this shape yourself.
      applyServerErrors(formApi, {fields: {email: 'Already invited'}, form: 'Nothing was sent.'});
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
      <form.AppField name="email">{(field) => <field.TextField label="Email" required />}</form.AppField>
      <form.AppForm>
        <form.FormError />
        <Stack direction="row" spacing={1}>
          <form.SubmitButton submittingLabel="Sending…">Send invite</form.SubmitButton>
          <form.CancelButton onCancel={onCancel} />
        </Stack>
      </form.AppForm>
    </Stack>
  );
}
```

An empty submit focuses the email field. `Already invited` shows under it, `Nothing was
sent.` shows in `FormError`, and the field's message clears when the user edits it.
`CancelButton` takes `confirm` (a function that resolves `true` to leave) if a dirty form
should ask first; the package renders no dialog.

## Pick one role, with a way back to none

Story: "Form/Select and radio".

```tsx
import type {Option} from '@vt-labs/form';

const ROLES: Option<string>[] = [
  {value: 'admin', label: 'Admin', description: 'Manages users and billing'},
  {value: 'editor', label: 'Editor'},
  {value: 'viewer', label: 'Viewer'},
];

// defaultValues: {role: null}
<form.AppField name="role">
  {(field) => (
    <field.SelectField
      label="Role"
      options={ROLES}
      placeholder="Pick a role"
      emptyLabel="No role"
      tooltip="You can change this later"
    />
  )}
</form.AppField>;
```

`emptyLabel` adds a first item that sets the value back to `null`. With few options, the same
`options` work in `RadioGroupField` (`row` lays them out horizontally). The value is the
option's `value`, or `null`, never `''`.

## Suggest values but take any text

Story: "Form/Searchable and multi select", "Free text with suggestions". For a value the user
may pick from what exists or name for the first time, such as a hardware revision or a tag:

```tsx
// defaultValues: {revision: ''}
<form.AppField name="revision">
  {(field) => <field.AutocompleteTextField label="Revision" options={knownRevisions} required />}
</form.AppField>
```

The form holds the text, as a `TextField` does, so a schema checks it the same way. When every
value must be one of the options, use `SearchableSelectField`, which holds the option's
`value` or `null`.

## Filters outside a form

Story: "Form/Controlled field". A list page keeps its filters in state or in the URL and
sends them as query parameters; there is no form to submit:

```tsx
const [status, setStatus] = useState<string | null>(null);
const [from, setFrom] = useState<string | null>(null);
const {data, error} = useOrders({status, from});

<Stack direction="row" spacing={1}>
  <ControlledField value={status} onChange={setStatus}>
    <SelectField label="Status" options={STATUSES} emptyLabel="All" size="small" />
  </ControlledField>
  <ControlledField value={from} onChange={setFrom} error={error?.fields?.from ?? null}>
    <DateField label="From" size="small" />
  </ControlledField>
</Stack>;
```

`error` shows while the page passes it, even as the user edits, so the API's refusal stays
until the next response says otherwise. A value the page sets (a Clear filters button) moves
the field without calling `onChange`.

A half-typed date reports `null`, the same as a clear, with `isDraft: true` as `onChange`'s
second argument. A page that should keep its last day while the user types, and fall back to
a default only on a clear, checks it: `onChange={(next, {isDraft}) => { if (!isDraft) setFrom(next ?? today); }}`.
After the clear the picker shows the default day again, since the page's value is what it shows.

## Search a large list as the user types

Story: "Form/Async autocomplete".

```tsx
interface Member {
  readonly id: string;
  readonly name: string;
}

declare function fetchMembers(query: string, init: {signal: AbortSignal}): Promise<Member[]>;

// defaultValues: {owner: null as Member | null}
<form.AppField name="owner">
  {(field) => (
    <field.AsyncAutocompleteField
      label="Owner"
      placeholder="Search people"
      loadOptions={(query, {signal}) => fetchMembers(query, {signal})}
      getOptionValue={(member) => member.id}
      getOptionLabel={(member) => member.name}
      minQueryLength={1}
    />
  )}
</form.AppField>;
```

Pass `signal` on to your request: a newer query aborts the one it replaces. The form stores
the whole option object (`Member | null`), or `Member[]` with `multiple`. Requests wait
`debounceMs` (300 by default) after the last keystroke.

## Dates, times and a date range

Story: "Form/Pickers". Import from `@vt-labs/form/pickers` and mount `LocalizationProvider`
once, above every form, with the adapter your app uses:

```tsx
import {AdapterDateFns} from '@mui/x-date-pickers/AdapterDateFns';
import {LocalizationProvider} from '@mui/x-date-pickers/LocalizationProvider';
import {DateField, DateRangeField, DateTimeField, TimePickerField} from '@vt-labs/form/pickers';

const {useAppForm} = createAppForm({
  fieldComponents: {DateField, DateRangeField, DateTimeField, TimePickerField},
  formComponents: {SubmitButton},
});

// defaultValues: {start: '2026-03-09', opensAt: '09:00', from: null, stay: {start: '2026-05-01', end: '2026-05-04'}}
<LocalizationProvider dateAdapter={AdapterDateFns}>
  <form.AppField name="start">{(field) => <field.DateField label="Start date" />}</form.AppField>
  <form.AppField name="opensAt">{(field) => <field.TimePickerField label="Opens at" ampm={false} />}</form.AppField>
  <form.AppField name="from">{(field) => <field.DateTimeField label="From" disableFuture />}</form.AppField>
  <form.AppField name="stay">{(field) => <field.DateRangeField label="Stay" />}</form.AppField>
</LocalizationProvider>;
```

The values stay strings whatever the adapter: `'YYYY-MM-DD'`, `'HH:mm'`, `{start, end}`, and
for `DateTimeField` a UTC instant (`'2026-03-09T14:30:00.000Z'`) for the moment the user
picked in their own time zone, ready for a `timestamptz` query parameter. To keep the pickers out of the first load, register them with `lazyField`
(README, "Heavy fields").

## A list of whole numbers, such as reminder offsets

Story: "Form/Integer list".

```tsx
// defaultValues: {reminders: [15, 60]}
<form.AppField name="reminders">
  {(field) => <field.IntegerListField label="Reminder offsets" unit="min" min={5} max={1440} sorted />}
</form.AppField>
```

Comma, `Enter` or blur commits an entry as a chip. An entry outside `min` and `max`, a
repeat, or anything that is not a whole number stays on screen as an error chip, never
reaches the value, and blocks submit until the user fixes or removes it. `unit` is shown on
screen, so pass it translated.

## A compact editor in a side panel

Story: "Form/Dense form".

```tsx
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import {FormConfigProvider} from '@vt-labs/form';

const KINDS = [
  {value: 'room', label: 'Room'},
  {value: 'desk', label: 'Desk'},
];

// defaultValues: {name: 'Meeting room 2', kind: 'room', capacity: 8, opening: 540, bookable: true}
<FormConfigProvider size="small">
  <Paper variant="outlined" sx={{width: 360, p: 2}}>
    <Stack component="form" spacing={0.5} noValidate onSubmit={/* as above */}>
      <form.AppField name="name">{(field) => <field.TextField label="Name" />}</form.AppField>
      <form.AppField name="kind">{(field) => <field.SelectField label="Kind" options={KINDS} />}</form.AppField>
      <form.AppField name="capacity">
        {(field) => <field.NumberField label="Capacity" unit="people" min={1} max={40} />}
      </form.AppField>
      <form.AppField name="opening">{(field) => <field.DurationField label="Opens after midnight" />}</form.AppField>
      <form.AppField name="bookable">{(field) => <field.CheckboxField label="Bookable" />}</form.AppField>
      <form.AppForm>
        <Stack direction="row" spacing={1}>
          <form.SubmitButton>Save</form.SubmitButton>
          <form.CancelButton onCancel={onCancel} />
        </Stack>
      </form.AppForm>
    </Stack>
  </Paper>
</FormConfigProvider>;
```

Every field and both buttons take the provider's `size`. A field's own `size` prop wins.
`DurationField` stores minutes (`540` is 9 hours), offered in 15-minute steps up to 24 hours
by default.
