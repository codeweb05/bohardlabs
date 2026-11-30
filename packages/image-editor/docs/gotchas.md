# @vt-labs/image-editor gotchas

What a consuming app gets wrong most often, and the contract behind each.

## Peers

Everything the package imports is a peer, so the app's copy is the only one in the bundle.
Install all of them:

| Peer                  | Range      |
| --------------------- | ---------- |
| `react`, `react-dom`  | `^19.0.0`  |
| `@mui/material`       | `^9.0.0`   |
| `@mui/icons-material` | `^9.0.0`   |
| `@emotion/react`      | `^11.14.0` |
| `@emotion/styled`     | `^11.14.0` |
| `cropperjs`           | `^2.2.0`   |

`cropperjs` is easy to miss: nothing in your code imports it. The editor loads it with a
dynamic `import('cropperjs')` the first time it opens, so a missing install shows up as a
bundler resolution error or a failed chunk load, not at your own import. It must be
cropperjs 2; the 1.x API is different.

The package is ESM only and has one entry point, `@vt-labs/image-editor`. There are no
subpaths to import from.

## SSR and the lazy cropper

Importing the package is safe on the server. cropperjs registers custom elements, which
touches `customElements`, so the editor imports it only from an effect the first time the
dialog opens, never at module load. A failed load is forgotten and retried on the next open.

The editor itself needs the browser: canvas, `Image` decoding, `URL.createObjectURL` and
`fetch`. Render it only on the client, which it is anyway
once `open` is true.

## Sources

- A URL `source` is fetched with `fetch(url, {mode: 'cors'})`. A cross-origin URL must send
  CORS headers, or the load fails with `load-failed`. Without CORS the canvas would be
  tainted and could not export.
- The type check runs on the fetched or given blob's MIME type. A `Blob` with an empty
  `type` fails `accept` as `unsupported-type`.
- The working copy is scaled to at most 4096 px on its long edge (iOS Safari's canvas
  limit). `input.minWidth` and `minHeight` are checked against the original.
- Changing `source` while open loads the new image and clears undo history.

## The dialog's lifecycle

- `open` and `source` belong to you. The editor never closes itself after Apply: close it in
  `onApply` once your upload succeeds.
- Throw or reject from `onApply` to report a failed upload. The dialog stays open with the
  edits intact and shows `labels.applyFailed`. Do not swallow the error and close.
- Closing discards every edit. An export that finishes after the dialog closed calls neither
  `onApply` nor `onError`.
- `onApply` gets `result.type`, the type the browser actually produced. Use it, not
  `output.type`, for the upload's content type: a browser that cannot encode WebP falls back.

## Output

- `maxWidth` and `maxHeight` only scale down.
- `maxBytes` never returns a file over the limit. If it cannot fit above 64 px on the long
  edge you get `onError({code: 'output-too-large'})` and no file.
- A PNG ignores `quality`; only size reduction helps a PNG meet `maxBytes`.
- A circle crop defaults to PNG. Ask for JPEG and the corners are filled with
  `output.background`.

## Theme

Colours come from the MUI theme: the crop handles, the canvas focus ring and the active drop
zone use `primary.main`, borders use `divider`, and the image sits on `grey.900` in light and
dark mode. Wrap the editor in your `ThemeProvider`; there are no colour props.

The phone layout is chosen by the theme's `sm` breakpoint: below it the dialog is full screen
with a floating tool pill. Custom breakpoints move that switch.

## Labels and i18n

There is no i18n framework inside. Every visible and announced string is a key of
`ImageEditorLabels` with an English default in `DEFAULT_IMAGE_EDITOR_LABELS`. Pass a partial
object as `labels`; missing or `undefined` keys stay English.

Several keys are functions (`rotated`, `zoomValue`, `cropChanged` and others) so a
translation can place the number itself. Passing a string where a function is expected is a
type error. Error messages are labels too (`errorTooSmall`, `errorOutputTooLarge`, and the
rest), separate from the `code` that `onError` receives.

## Browser support for adjustments

Brightness, contrast, saturation and presets need `CanvasRenderingContext2D.filter`. Safari
before 18 lacks it; there the Adjust tab is replaced by `labels.adjustUnavailable` rather than
showing a preview the export could not match.

## Deprecations

None. Before 1.0 a minor version may still change the API; read the changelog when you bump.
