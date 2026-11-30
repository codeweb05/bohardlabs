import Dialog from '@mui/material/Dialog';
import {useTheme} from '@mui/material/styles';
import useMediaQuery from '@mui/material/useMediaQuery';
import {useId, useState} from 'react';

import type {ImageEditorProps} from '../types.js';
import {EditorSession} from './EditorSession.js';
import {LabelsProvider} from './LabelsContext.js';

/**
 * A dialog that crops, rotates, flips and adjusts one image and hands back a `File` that
 * fits `output`. Open and close it through `open`; every edit is discarded on close.
 *
 * @example
 * ```tsx
 * <ImageEditor
 *   open={file !== null}
 *   source={file}
 *   onClose={() => setFile(null)}
 *   onApply={async ({file: avatar}) => {
 *     await uploadAvatar(avatar);
 *     setFile(null);
 *   }}
 *   features={{crop: {shape: 'circle'}, straighten: false, adjust: false}}
 *   output={{type: 'image/png', maxWidth: 256, maxHeight: 256}}
 * />
 * ```
 */
export function ImageEditor({open, labels, ...props}: Readonly<ImageEditorProps>) {
  const titleId = useId();
  const theme = useTheme();
  const mobile = useMediaQuery(theme.breakpoints.down('sm'));
  // The session outlives `open` until the exit transition ends, so the dialog does not fade
  // out empty and nameless. Each opening gets its own key, so reopening mid-fade starts clean.
  const [shown, setShown] = useState({open, present: open, round: 0});
  if (shown.open !== open) {
    setShown(open ? {open, present: true, round: shown.round + 1} : {...shown, open});
  }
  // `open={file !== null} source={file}` clears the source in the same render that closes the
  // editor. The fading dialog keeps the image it had, instead of flashing the picker.
  const [source, setSource] = useState(props.source);
  if (open && source !== props.source) setSource(props.source);

  return (
    <LabelsProvider labels={labels}>
      <Dialog
        open={open}
        onClose={props.onClose}
        maxWidth="md"
        fullWidth
        fullScreen={mobile}
        aria-labelledby={titleId}
        slotProps={{transition: {onExited: () => setShown((current) => ({...current, present: current.open}))}}}
      >
        {shown.present && (
          <EditorSession key={shown.round} {...props} open={open} source={source} titleId={titleId} mobile={mobile} />
        )}
      </Dialog>
    </LabelsProvider>
  );
}
