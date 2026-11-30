# @vt-labs/image-editor API

Every export of `@vt-labs/image-editor`, from the package's types and JSDoc. The `.d.ts`
files in `dist/` are the authority; where this page and they disagree, they win.

There is one entry point, `@vt-labs/image-editor`. It exports one component, one constant
and ten types.

## `ImageEditor`

```ts
function ImageEditor(props: Readonly<ImageEditorProps>): JSX.Element;
```

A MUI `Dialog` that crops, rotates, flips, straightens and adjusts one image and hands back a
`File` that fits `output`. Open and close it through `open`; every edit is discarded on close.
Below the theme's `sm` breakpoint it goes full screen with a floating tool pill.

## `ImageEditorProps`

| Prop       | Type                                                   | Required | Default       | What it does                                                                                                                                   |
| ---------- | ------------------------------------------------------ | :------: | ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `open`     | `boolean`                                              |   yes    |               | Shows the dialog.                                                                                                                              |
| `source`   | `File \| Blob \| string \| null`                       |   yes    |               | The image, or a URL to fetch. `null` shows the built-in picker. A change while open loads the new image and clears history.                    |
| `onClose`  | `() => void`                                           |   yes    |               | Called by Cancel, Escape, the close button and the backdrop.                                                                                   |
| `onApply`  | `(result: ImageEditorResult) => void \| Promise<void>` |   yes    |               | Receives the finished file. While a returned promise is pending the editor is busy; if it rejects the editor stays open with the edits intact. |
| `onError`  | `(error: ImageEditorError) => void`                    |    no    |               | A source that failed the input rules or could not load, or an output that could not fit.                                                       |
| `features` | `ImageEditorFeatures`                                  |    no    | every tool on | Which tools show.                                                                                                                              |
| `input`    | `ImageEditorInput`                                     |    no    |               | Rules a source must pass before it is shown.                                                                                                   |
| `output`   | `ImageEditorOutput`                                    |    no    |               | What the produced file must look like.                                                                                                         |
| `labels`   | `Partial<ImageEditorLabels>`                           |    no    | English       | Any subset of the strings; missing or `undefined` keys fall back to `DEFAULT_IMAGE_EDITOR_LABELS`.                                             |

`open` and `source` are yours to hold. The dialog does not close itself on Apply: close it in
`onApply` once the upload has succeeded.

## `ImageEditorFeatures`

Every entry is `boolean | options`. `false` removes the tool and its controls, `true` or
leaving it out uses its defaults. Every tool is on by default.

| Key          | Type                                                                                             | Default when on                                           | What it does                                                                                                            |
| ------------ | ------------------------------------------------------------------------------------------------ | --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `crop`       | `boolean \| {ratios?: CropRatio[]; shape?: CropShape}`                                           | `ratios: ['free', '1:1', '4:3', '16:9']`, `shape: 'rect'` | The first ratio is the starting one. `shape: 'circle'` locks the ratio to 1:1. `false` exports the whole frame.         |
| `zoom`       | `boolean \| {min?: number; max?: number; slider?: boolean}`                                      | `min: 1`, `max: 3`, `slider: true`                        | Zoom 1 is the largest crop of the current shape. `slider: false` hides the visible control.                             |
| `rotate`     | `boolean`                                                                                        | `true`                                                    | 90° steps.                                                                                                              |
| `flip`       | `boolean \| {horizontal?: boolean; vertical?: boolean}`                                          | both `true`                                               | Flip buttons. With both `false` the tool is off.                                                                        |
| `straighten` | `boolean \| {range?: number}`                                                                    | `range: 45`                                               | Fine rotation within ±`range` degrees, held between 1 and 90.                                                           |
| `adjust`     | `boolean \| {brightness?: boolean; contrast?: boolean; saturation?: boolean; presets?: boolean}` | all four `true`                                           | An Adjust tab. With all four `false` the tool is off. Hidden where the browser lacks `CanvasRenderingContext2D.filter`. |
| `history`    | `boolean`                                                                                        | `true`                                                    | Undo and Redo buttons, and Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z.                                                             |
| `replace`    | `boolean`                                                                                        | `true`                                                    | A Replace image button that opens the picker.                                                                           |

## `ImageEditorInput`

Checked before the image is shown. A failure calls `onError` and shows a message in the dialog.

| Key         | Type       | Default                                                  | What it does                                                                      |
| ----------- | ---------- | -------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `accept`    | `string[]` | `['image/jpeg', 'image/png', 'image/webp', 'image/gif']` | Allowed MIME types. `'image/*'` style wildcards work. Also the picker's `accept`. |
| `minWidth`  | `number`   | none                                                     | Smallest width in pixels, else `too-small`.                                       |
| `minHeight` | `number`   | none                                                     | Smallest height in pixels, else `too-small`.                                      |
| `maxBytes`  | `number`   | none                                                     | Largest source file, else `too-large`.                                            |

## `ImageEditorOutput`

| Key          | Type         | Default                                                                   | What it does                                                                                                                     |
| ------------ | ------------ | ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `type`       | `OutputType` | the source's type when JPEG, PNG or WebP, otherwise PNG; PNG for a circle | The encoding asked for.                                                                                                          |
| `quality`    | `number`     | `0.92`                                                                    | 0 to 1, for JPEG and WebP.                                                                                                       |
| `maxWidth`   | `number`     | none                                                                      | The crop is scaled down to fit, never up.                                                                                        |
| `maxHeight`  | `number`     | none                                                                      | As `maxWidth`.                                                                                                                   |
| `maxBytes`   | `number`     | none                                                                      | Quality drops (not below 0.6), then size, until the file fits. Below 64 px on the long edge it gives up with `output-too-large`. |
| `background` | `string`     | `'#ffffff'`                                                               | Fills a circle's corners when the type has no transparency.                                                                      |
| `fileName`   | `string`     | `'image'`                                                                 | Without extension; the extension follows the type actually produced.                                                             |

## `ImageEditorResult`

What `onApply` receives.

| Key      | Type     | What it is                                                                                        |
| -------- | -------- | ------------------------------------------------------------------------------------------------- |
| `file`   | `File`   | The finished image.                                                                               |
| `width`  | `number` | Its width in pixels.                                                                              |
| `height` | `number` | Its height in pixels.                                                                             |
| `type`   | `string` | The type actually produced, which can differ from `output.type` where a browser cannot encode it. |

## `ImageEditorError` and `ImageEditorErrorCode`

```ts
interface ImageEditorError {
  code: ImageEditorErrorCode;
  cause?: unknown;
}
type ImageEditorErrorCode = 'unsupported-type' | 'too-small' | 'too-large' | 'load-failed' | 'output-too-large';
```

| Code               | When                                                                                   | Label shown in the dialog |
| ------------------ | -------------------------------------------------------------------------------------- | ------------------------- |
| `unsupported-type` | The source's MIME type is not in `input.accept`.                                       | `errorUnsupportedType`    |
| `too-small`        | The decoded image is under `input.minWidth` or `input.minHeight`.                      | `errorTooSmall`           |
| `too-large`        | The source file is over `input.maxBytes`.                                              | `errorTooLarge`           |
| `load-failed`      | The URL could not be fetched (including a CORS refusal) or the image would not decode. | `errorLoadFailed`         |
| `output-too-large` | `output.maxBytes` cannot be met above 64 px on the long edge.                          | `errorOutputTooLarge`     |

A rejected `onApply` is not an `ImageEditorError`; the dialog shows `labels.applyFailed` instead.

## `CropRatio`, `CropShape`, `OutputType`

```ts
type CropRatio = 'free' | '1:1' | '4:3' | '16:9' | number; // a number is width ÷ height
type CropShape = 'rect' | 'circle';
type OutputType = 'image/jpeg' | 'image/png' | 'image/webp';
```

A ratio that is not usable (zero, negative, not finite) is dropped from `crop.ratios`; if none
are left, the default four apply.

## `DEFAULT_IMAGE_EDITOR_LABELS` and `ImageEditorLabels`

`DEFAULT_IMAGE_EDITOR_LABELS: ImageEditorLabels` holds the English text for every string the
editor shows or announces. `ImageEditorLabels` is its type. Most keys are `string`; these are
functions:

| Key               | Signature                                   | Default output             |
| ----------------- | ------------------------------------------- | -------------------------- |
| `ratioName`       | `(ratio: CropRatio) => string`              | `'Free'`, `'4:3'`, `'1.5'` |
| `straightenValue` | `(degrees: number) => string`               | `'12°'`                    |
| `zoomValue`       | `(percent: number) => string`               | `'150%'`                   |
| `rotated`         | `(degrees: number) => string`               | `'Rotated 90°'`            |
| `straightened`    | `(degrees: number) => string`               | `'Straightened 12°'`       |
| `cropChanged`     | `(width: number, height: number) => string` | `'Crop 400 × 300'`         |
| `zoomChanged`     | `(percent: number) => string`               | `'Zoom 150%'`              |

The string keys, grouped:

- Dialog: `title`, `apply`, `applying`, `applyFailed`, `cancel`, `close`, `done` (Apply in the
  mobile header), `reset`, `undo`, `redo`, `replace`, `loading`.
- Tabs: `cropTab`, `adjustTab`, `adjustUnavailable`.
- Tools: `ratio`, `rotateLeft`, `rotateRight`, `flipHorizontal`, `flipVertical`, `flip` (the
  mobile menu that holds both flips), `straighten`, `zoom`, `brightness`, `contrast`,
  `saturation`, `adjustment`, `presets`, `presetOriginal`, `presetVivid`, `presetMono`,
  `presetFade`, `presetDramatic`, `toolbar` (the mobile pill).
- Canvas and picker: `canvas`, `keyHelp`, `pickerPrompt`, `pickerChoose`.
- Announcements: `flipped`, `undone`, `redone`, `resetDone`.
- Errors: `errorUnsupportedType`, `errorTooSmall`, `errorTooLarge`, `errorLoadFailed`,
  `errorOutputTooLarge`.
