# Gotchas

What goes wrong when `@vt-labs/form` meets an app, and what to do instead.

## Peers

The package has no `dependencies`. Everything it imports is a peer, so the app's copies are
the only copies in the bundle.

| Peer                   | Range      | Needed for                   |
| ---------------------- | ---------- | ---------------------------- |
| `react`, `react-dom`   | `^19.0.0`  | everything                   |
| `@mui/material`        | `^9.0.0`   | everything                   |
| `@mui/icons-material`  | `^9.0.0`   | everything                   |
| `@emotion/react`       | `^11.14.0` | everything                   |
| `@emotion/styled`      | `^11.14.0` | everything                   |
| `@tanstack/react-form` | `^1.33.0`  | everything                   |
| `@mui/x-date-pickers`  | `^9.0.0`   | `@vt-labs/form/pickers` only |
| `mui-tel-input`        | `^11.0.0`  | `@vt-labs/form/phone` only   |

- The last two are optional peers. Install one only if you import its entry. The root entry
  never imports either, so a form without dates or phones does not need them.
- `@vt-labs/form/maps` has no peer. You load the geocoder yourself (for Google, the Places
  library through the Maps JavaScript API bootstrap) and hand it to
  `createGooglePlacesProvider`. The package ships no script loader.
- The pickers bring no date library. Install the adapter's library (`date-fns` or `dayjs`)
  and mount `LocalizationProvider` with its adapter above the form. MUI's pickers do not
  render without it.
- React 18 and MUI 7 or 8 are outside the ranges.

## Import from the right entry

`DateField`, `DateTimeField`, `DateRangeField` and `TimePickerField` come from `@vt-labs/form/pickers`,
`PhoneField` from `@vt-labs/form/phone`, and `LocationSearchField`, `AddressField`,
`createGooglePlacesProvider` and `EMPTY_ADDRESS` from `@vt-labs/form/maps`. The root entry
does not re-export them.

Importing anything at runtime from a subpath loads that whole entry. `lazyField` keeps a
field out of the first load only when the module that calls `createAppForm` imports nothing
else from that subpath at runtime (a type import costs nothing).

## Module level, not render

- `createAppForm` once per app, at module level.
- `lazyField` at module level. Inside a component it makes a new lazy component on every
  render, and the field remounts each time.
- `createGooglePlacesProvider` once, at module level or in `useMemo`. A new provider per
  render starts a new Google billing session each time and drops the predictions a pick is
  resolved through.
- `FormConfigProvider`'s `labels` and `formatError` stable (module level or `useMemo`), or
  the provider rebuilds its value on every render.

## Value shapes

A field warns once in the console, in development, when the form holds another shape. The
usual causes:

- `''` for an empty choice. `SelectField`, `RadioGroupField`, `SearchableSelectField`,
  `NumberField`, `DurationField` and the pickers use `null`.
- A `Date` in a picker field. `DateField` holds `'YYYY-MM-DD'`, `TimePickerField` `'HH:mm'`,
  `DateRangeField` `{start, end}` of those strings, whatever the adapter. `DateTimeField` holds
  an ISO instant string (`date.toISOString()`), never the `Date` itself.
- `{}` or `null` for an address. `AddressField` needs all six parts; start from
  `EMPTY_ADDRESS`.
- A formatted phone number. `PhoneField` holds E.164 (`'+4930123456'`) or `null`.

`AsyncAutocompleteField` does not check: its option type is yours.

## A field outside a form

A field rendered with no form and no `ControlledField` around it throws: it reads its value
from the form's field context. For a filter bar or any value held in the page's own state,
wrap the field in `ControlledField`.

## Validation and submit

- `required` marks the field and sets `aria-required`. It does not validate. Put the rule in
  your schema.
- `min` and `max` on `NumberField` move the arrow keys and the helper line. Typing is not
  clamped; reject out-of-range values in the schema.
- Do not disable `SubmitButton` for an invalid form. It is disabled only while submitting,
  because pressing it is how every error shows and the first invalid field gets focus.
- An error shows only once the field is touched, and only the first error shows.
- `PhoneField` does not check that the number exists. Refine the schema with
  `matchIsValidTel` from `mui-tel-input`. That pulls libphonenumber's metadata into whatever
  chunk the schema lives in.
- `FileField` never uploads. Send the `File` from your submit handler.

## Server errors

`applyServerErrors` takes `{fields, form}` keyed by TanStack field path. Turning your API's
response body into that shape is your job. A path with no mounted field is added to the form
message, which shows only if `FormError` is rendered inside `form.AppForm`.

## Labels and translation

- Field text (`label`, `description`, `placeholder`, `tooltip`, `emptyLabel`, `unit`) is
  always a prop. Pass it already translated.
- Words the package puts on screen itself (show password, cancel, file messages, number
  range hints, the address part labels) come from `FormConfigProvider`'s `labels`, a partial
  `FormLabels` merged over `DEFAULT_FORM_LABELS`. Some keys are functions; keep their
  signatures.
- Error sentences go through `formatError`, which receives a Standard Schema issue.
- `CancelButton` with no children reads the `cancel` label. `SubmitButton` has no default
  text: its `children` are required.
- `PhoneField` country names follow `langOfCountryName`, not the labels.

## Theme and size

The fields are MUI components and take every colour from your theme. `size` comes from the
field's own prop first, then `FormConfigProvider`'s `size`, then MUI's default, so a theme
that sets `defaultProps.size` still applies.

## SSR

Nothing touches `window` or `document` when a module loads, so every entry can be imported
on the server. The fields are ordinary React client components:

- Under the Next.js App Router, render the form from a file marked `'use client'`. The
  package's own files carry no such directive.
- `FileField`'s photo preview creates its object URL in an effect, so it runs only in the
  browser.
- Focusing the first invalid field happens on submit, in the browser.
- The Google Places library is yours to load, in the browser.

## Network and CSP

- `PhoneField` loads flag images from flagcdn.com by default. Under a strict CSP, or to avoid
  the third-party request, pass `getFlagElement`.
- `LocationSearchField` and `AddressField` send a request per search after `minQueryLength`
  (3) characters and `debounceMs` (300). Each request costs money; raise them rather than
  lower them.

## Deprecations

None. Nothing in the public surface is marked `@deprecated` as of this version.
