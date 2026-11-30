# @vt-labs/image-editor recipes

Task-shaped examples, each taken from a story in the package's showcase. `api.md` has every
prop; `gotchas.md` has what tends to go wrong.

In every recipe the app owns `open` and `source`, and closes the dialog itself once the upload
succeeds. The editor never closes on Apply by its own choice.

## Edit a picked file and upload it

```tsx
import {ImageEditor} from '@vt-labs/image-editor';
import {useState} from 'react';

export function PhotoField({upload}: {readonly upload: (file: File) => Promise<void>}) {
  const [file, setFile] = useState<File | null>(null);
  return (
    <>
      <input type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      <ImageEditor
        open={file !== null}
        source={file}
        onClose={() => setFile(null)}
        onApply={async (result) => {
          await upload(result.file);
          setFile(null);
        }}
      />
    </>
  );
}
```

While the promise from `onApply` is pending the dialog shows it is busy. If it rejects, the
dialog stays open with every edit in place, shows `labels.applyFailed`, and Apply can be
pressed again (story `Errors`).

## A round avatar of a fixed size

```tsx
<ImageEditor
  open={file !== null}
  source={file}
  onClose={() => setFile(null)}
  onApply={saveAvatar}
  features={{crop: {shape: 'circle'}, flip: false}}
  output={{type: 'image/png', maxWidth: 256, maxHeight: 256}}
/>
```

A circle locks the ratio to 1:1 and defaults the output to PNG, so the corners are
transparent. In JPEG the corners take `output.background` instead, `'#ffffff'` unless you set
it (stories `Avatar`, `RoundJpeg`). On a phone, a crop-and-zoom-only avatar picker is
`features={{crop: {shape: 'circle'}, zoom: {slider: false}, rotate: false, flip: false,
straighten: false, adjust: false, history: false, replace: false}}` (story `MobileAvatar`).

## Let the user pick the image inside the dialog

```tsx
<ImageEditor open={open} source={null} onClose={() => setOpen(false)} onApply={save} />
```

`source={null}` opens on a drop zone with a Choose image button. A dropped or chosen file is
checked against `input` and opened. The Replace image button (on unless
`features.replace` is `false`) swaps the picture later and starts a clean history (stories
`PickerAndReplace`, `DragAndDrop`).

## Offer only some crop ratios

```tsx
<ImageEditor {...props} features={{crop: {ratios: ['1:1', '4:3', '16:9', 'free']}}} />
```

The first ratio is the one the crop starts on. A number is width ÷ height, so `3 / 4` is a
portrait 3:4 (story `CropRatios`).

## A small editor: crop and rotate only

```tsx
<ImageEditor
  {...props}
  features={{zoom: {slider: false}, straighten: false, adjust: false, history: false, replace: false}}
/>
```

Every tool is on by default; `false` removes a tool and its controls (story `Minimal`).
`zoom: {slider: false}` keeps zoom by keyboard and gesture but hides the slider.

## Fit an upload size limit

```tsx
<ImageEditor
  {...props}
  input={{accept: ['image/jpeg', 'image/png'], minWidth: 400, minHeight: 400, maxBytes: 20_000_000}}
  output={{type: 'image/jpeg', maxBytes: 80_000}}
  onError={(error) => log(error.code)}
/>
```

`input` rejects a source before it is shown, with `onError` and a message in the dialog.
`output.maxBytes` is met by lowering JPEG or WebP quality (never below 0.6), then shrinking;
if the image would drop under 64 px on its long edge, `onError` receives `output-too-large`
and no file is returned (story `UploadRules`). The `input` values above are illustrative.

## Translate the editor

```tsx
<ImageEditor
  {...props}
  labels={{
    title: 'Recadrer la photo',
    apply: 'Appliquer',
    cancel: 'Annuler',
    ratio: 'Format',
    rotateLeft: 'Pivoter à gauche',
    rotateRight: 'Pivoter à droite',
    rotated: (degrees) => `Pivoté de ${degrees}°`,
  }}
/>
```

Pass only the keys you change; the rest stay English. Screen-reader announcements are labels
too, and several are functions (story `CustomLabels`). `DEFAULT_IMAGE_EDITOR_LABELS` lists
every key.

## Brightness and presets, without the sliders

```tsx
<ImageEditor {...props} features={{adjust: {brightness: false, contrast: false, saturation: false}}} />
```

Leaves the Adjust tab with presets only (story `Presets`). Where the browser cannot apply
canvas filters (Safari before 18), the tab is replaced by `labels.adjustUnavailable` (story
`AdjustUnavailable`).
