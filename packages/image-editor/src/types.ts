import type {ImageEditorLabels} from './labels.js';

/** A crop ratio: `'free'`, one of the named ratios, or width ÷ height as a number. */
export type CropRatio = 'free' | '1:1' | '4:3' | '16:9' | number;

export type CropShape = 'rect' | 'circle';

export type OutputType = 'image/jpeg' | 'image/png' | 'image/webp';

/**
 * Which tools the editor shows. Every entry is `boolean | options`: `false` removes the
 * tool and its controls, `true` uses its defaults. Every tool is on by default.
 */
export interface ImageEditorFeatures {
  /**
   * The first ratio is the starting one. `shape: 'circle'` locks the ratio to 1:1.
   * @defaultValue `true`, which offers `['free', '1:1', '4:3', '16:9']` in a `'rect'` shape
   */
  crop?: boolean | {ratios?: CropRatio[]; shape?: CropShape};
  /**
   * Zoom 1 is the largest crop of the current shape. `slider: false` hides its visible control.
   * @defaultValue `true`, which is `{min: 1, max: 3, slider: true}`
   */
  zoom?: boolean | {min?: number; max?: number; slider?: boolean};
  /**
   * 90° steps.
   * @defaultValue `true`
   */
  rotate?: boolean;
  /** @defaultValue `true`, which is `{horizontal: true, vertical: true}` */
  flip?: boolean | {horizontal?: boolean; vertical?: boolean};
  /**
   * A "Replace image" button that opens the picker.
   * @defaultValue `true`
   */
  replace?: boolean;
  /**
   * Fine rotation within ±`range` degrees (default 45, held between 1 and 90).
   * @defaultValue `true`, which is `{range: 45}`
   */
  straighten?: boolean | {range?: number};
  /**
   * Brightness, contrast, saturation and presets, on an Adjust tab. Hidden where the browser lacks
   * `CanvasRenderingContext2D.filter`.
   * @defaultValue `true`, which turns on all four
   */
  adjust?: boolean | {brightness?: boolean; contrast?: boolean; saturation?: boolean; presets?: boolean};
  /**
   * Undo and redo, as buttons and as Ctrl/Cmd + Z.
   * @defaultValue `true`
   */
  history?: boolean;
}

/** Rules a source must pass before it is shown. */
export interface ImageEditorInput {
  /**
   * MIME types. Default: JPEG, PNG, WebP and GIF.
   * @defaultValue `['image/jpeg', 'image/png', 'image/webp', 'image/gif']`
   */
  accept?: string[];
  minWidth?: number;
  minHeight?: number;
  maxBytes?: number;
}

/** What the produced file must look like. */
export interface ImageEditorOutput {
  /** Default: the source's type when it is JPEG, PNG or WebP, otherwise PNG; PNG for a circle. */
  type?: OutputType;
  /**
   * 0 to 1, for JPEG and WebP. Default 0.92.
   * @defaultValue `0.92`
   */
  quality?: number;
  maxWidth?: number;
  maxHeight?: number;
  /** The file is made to fit, or the editor reports `output-too-large`. */
  maxBytes?: number;
  /**
   * Fills the corners of a circle when the type has no transparency. Default `'#ffffff'`.
   * @defaultValue `'#ffffff'`
   */
  background?: string;
  /**
   * Without extension; the extension follows the type actually produced. Default `'image'`.
   * @defaultValue `'image'`
   */
  fileName?: string;
}

export interface ImageEditorResult {
  file: File;
  width: number;
  height: number;
  /** The type actually produced, which can differ from `output.type` where a browser cannot encode it. */
  type: string;
}

export type ImageEditorErrorCode = 'unsupported-type' | 'too-small' | 'too-large' | 'load-failed' | 'output-too-large';

export interface ImageEditorError {
  code: ImageEditorErrorCode;
  cause?: unknown;
}

export interface ImageEditorProps {
  open: boolean;
  /** `null` shows the built-in picker. A change while open loads the new image and clears history. */
  source: File | Blob | string | null;
  /** Cancel, Escape, the close button and the backdrop. */
  onClose: () => void;
  /**
   * Receives the finished file. While a returned promise is pending the editor is busy;
   * when it rejects the editor stays open with the edits intact.
   */
  onApply: (result: ImageEditorResult) => void | Promise<void>;
  /** A source that failed the input rules or could not load, or an output that could not fit. */
  onError?: (error: ImageEditorError) => void;
  features?: ImageEditorFeatures;
  input?: ImageEditorInput;
  output?: ImageEditorOutput;
  labels?: Partial<ImageEditorLabels>;
}
