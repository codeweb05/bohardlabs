# Form roadmap

This is the feature backlog for `@vt-labs/form`. Where it stands next to everything else in
the repo is on [`../../roadmap.md`](../../roadmap.md). What the package is and why it is
shaped this way is in the
[design](../../superpowers/specs/2026-09-29-form-package-design.md); this file holds only
what comes after it.

Candidate features, each saying what exists today so the estimate reflects the real
remaining work. Items with `app` in the Source column came from a consuming admin app that
asked for them while building on the published package (2026-10-26).

## Status

| #   | Feature                              | Source | Status            |
| --- | ------------------------------------ | ------ | ----------------- |
| 1   | A field for a list of whole numbers  | app    | done (2026-11-26) |
| 2   | Number field: unit, min, max, step   | app    | done (2026-11-26) |
| 3   | File or photo field                  | app    | done (2026-11-27) |
| 4   | A size option for denser forms       | app    | done (2026-11-26) |
| 5   | A date-and-time field                | app    | done (2026-12-01) |
| 6   | Free text with suggestions           | app    | done (2026-12-01) |
| 7   | A field outside a form               | app    | done (2026-12-01) |
| 8   | A cleared picker or a draft          | app    | done (2026-12-08) |
| 9   | The host's value wins after a change | app    | done (2026-12-08) |

---

## 1. A field for a list of whole numbers

One field whose value is `number[]`, entered as chips or as a comma-separated list, each
entry a whole number.

**Why it matters:** a consuming app edits settings such as reminder offsets ("15, 30, 60
minutes") that are a list of integers. Without a field for it, the app either renders
several `NumberField`s with its own add and remove buttons, or parses a `TextField` by hand
and maps the errors back itself.

**What exists:** `NumberField` (one number, `allowDecimals`) and `MultiSelectField` (chips,
but over a fixed option list). `useFieldBinding` and `FieldShell` are exported, so the field
can be built from the same parts.

**What is missing:** the field itself. Settle three things in the design: how an entry that
is not a whole number is shown (kept as an invalid chip with an error, not silently
dropped), whether duplicates and order matter (an option each), and whether the per-entry
bounds from item 2 apply to every entry. The value is always `number[]`, never strings.

## 2. Number field with a unit, a minimum, a maximum and a step

**Why it matters:** a consuming app has numeric settings measured in minutes, hours or
percent, each with a range. Today the unit lives in the label ("Grace period (minutes)")
and the range is checked only by the form's schema, so the user learns the limit after
typing past it.

**What exists:** `NumberField` takes `decimalSeparator`, `allowDecimals` and
`placeholder`. It has no `min`, `max`, `step` or adornment.

**What is missing:** `unit?: string` rendered as an end adornment (a prop, so the consumer
translates it), and `min`, `max` and `step`. Bounds should be shown and announced
(`aria-valuemin`, `aria-valuemax`, a helper line from `labels`) and used by arrow-key
stepping; they should not clamp what the user types, since the schema stays the one place a
value is rejected. Decide whether `step` also limits the decimals a user may type.

## 3. File or photo field

A field that takes one file (or several), shows what was chosen, and holds a `File` value,
with a photo variant that previews the image.

**Why it matters:** a consuming app has forms that carry an image beside ordinary fields.
Out of the form package, each app builds its own input, preview, size and type checks, and
error display.

**What exists:** nothing. File upload was declared out of scope for the first version in the
design. `@vt-labs/image-editor` returns a `File` from its dialog and could be what the photo
variant opens to crop or rotate.

**What is missing:** the field, with `accept`, `maxBytes`, `multiple`, a remove action, and
errors from `labels`. Two design questions first: whether the photo variant takes
`@vt-labs/image-editor` as an optional peer (a subpath entry, per decision 0009) or only
exposes a hook point for any editor, and whether upload itself stays the consumer's job
(the field holds a `File`, the consumer sends it). The second should be yes.

## 4. A size option for denser forms

**Why it matters:** a consuming app puts forms in side panels and dialogs where MUI's
default field height wastes space. The design says field size follows the theme's MUI
defaults, so today the only way to get small fields is a theme override that changes every
`TextField` in the app, not just the forms that want it.

**What exists:** none of the fields take `size`; each renders MUI's default.

**What is missing:** `size?: 'small' | 'medium'` on `CommonFieldProps`, passed to the MUI
input, and a form-wide default through `FormConfigProvider` so a dense form does not repeat
it on every field. Check the label, helper text and `InfoTooltip` spacing at `small`.

## 5. A date-and-time field

**Why it matters:** a consuming app filters an audit log by a From and a To moment. With only
`DateField` and `TimePickerField`, it builds its own `datetime-local` input and converts to a
UTC instant by hand, outside the form's error and size handling.

**What exists:** `DateTimeField` in `@vt-labs/form/pickers`. The form holds an ISO 8601 instant
(`toISOString()`) or `null`; the user picks in the browser's time zone. `minDateTime`,
`maxDateTime`, `disablePast`, `disableFuture`, `ampm` and `minutesStep` pass to MUI.

**What is missing:** nothing. A field for a zone other than the browser's would take a
`timezone` prop and the adapter's zone plugin; no consumer has asked.

## 6. Free text with suggestions

**Why it matters:** a consuming app asks for a hardware revision that is either one already
listed or a new one, since the first upload for a revision is what makes it.
`SearchableSelectField` takes only an option's value, so the app built its own MUI
`Autocomplete` on `useFieldBinding` and `FieldShell`.

**What exists:** `AutocompleteTextField` in the root entry. `options` is a `string[]` of
suggestions; the form holds whatever text the user leaves, `''` when empty.

**What is missing:** nothing. Suggestions loaded from a server as the user types would join
`AsyncAutocompleteField`'s loader to this field; no consumer has asked.

## 7. A field outside a form

**Why it matters:** a consuming app's list pages filter by a day, a status and a model, held in
the page's URL and sent as query parameters. The package's fields read a form's field
context, so the app rendered plain MUI inputs there, with their own label, size and error
layout.

**What exists:** `ControlledField` in the root entry. It wraps one of the package's fields in
a one-field form of its own, follows the host's `value`, reports the user's edits through
`onChange` (never a change `value` made), and shows the host's `error` while it is set.

**What is missing:** nothing. Several controlled fields validated together are a form; no
consumer has asked for more.

## 8. A cleared picker or a draft, outside a form

**Why it matters:** a consuming app's filter page holds a day and falls back to a default
when the user clears it. Through `ControlledField` a date picker reported `onChange(null)`
both for a clear and for a half-typed year, so the page ignored every null to keep a
half-typed date from resetting it, and its users could not clear the day.

**What exists:** `onChange` takes a second argument, `{isDraft}`. It is `true` when the null
stands for an entry the picker cannot hold yet (half-typed, or outside its min or max) and
`false` for a clear and for every other field. The null is still reported, as before, so a
host that drops a filter on any null keeps working; holding the call back instead would
have changed what such a host sees, a major.

**What is missing:** nothing.

## 9. The host's value wins after a change, outside a form

**Why it matters:** a consuming admin app's filter shows a default day, and maps a clear back
to that day. Its `value` therefore never moved, and `ControlledField` synced from `value`
only when it moved, so the picker stayed blank while the page still filtered by the default.

**What exists:** after each change reported with `isDraft: false`, `ControlledField` shows
`value` again if the host left it where it was, as a controlled React input does. A draft is
left on screen, so a half-typed date is never pulled back, and the field's input stays
mounted, so it keeps focus. A host that takes each value sees no difference.

**What is missing:** nothing.
