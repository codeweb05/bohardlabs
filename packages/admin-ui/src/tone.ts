/**
 * How a value reads at a glance. Each tone maps to a palette entry of the consumer's theme,
 * so a re-themed app moves every tile and timeline dot with it.
 *
 * | Tone      | Palette           |
 * | --------- | ----------------- |
 * | `neutral` | `text.disabled`   |
 * | `ok`      | `success.main`    |
 * | `warn`    | `warning.main`    |
 * | `error`   | `error.main`      |
 * | `info`    | `info.main`       |
 */
export type StatusTone = 'neutral' | 'ok' | 'warn' | 'error' | 'info';

const TONE_COLOR: Record<StatusTone, string> = {
  neutral: 'text.disabled',
  ok: 'success.main',
  warn: 'warning.main',
  error: 'error.main',
  info: 'info.main',
};

/**
 * The theme path for a tone, for an `sx` colour value. An unknown tone (a consumer passing
 * a string from an API) falls back to neutral rather than to no colour.
 */
export function toneColor(tone: StatusTone | null | undefined): string {
  return tone && Object.hasOwn(TONE_COLOR, tone) ? TONE_COLOR[tone] : TONE_COLOR.neutral;
}
