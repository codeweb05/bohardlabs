/**
 * Every word `TimelineList` puts on screen or reads to a screen reader. Pass a partial map to
 * the `labels` prop to translate or reword; the keys you leave out keep these defaults.
 * Day headers and times are not here: they come from `Intl` in the list's locale, or from
 * `formatDayLabel` and `formatTime`.
 */
export interface TimelineListLabels {
  /** The paging button under the list. */
  readonly showOlder: string;
  /** The text shown when there are no entries. */
  readonly empty: string;
  /** The accessible name of the placeholder shown while the first page loads. */
  readonly loading: string;
  /** The message of the default error state. */
  readonly error: string;
  /** The retry button of the default error state. */
  readonly retry: string;
  /** The accessible name of an entry's expand button while it is collapsed. */
  readonly showDetails: string;
  /** The accessible name of an entry's expand button while it is expanded. */
  readonly hideDetails: string;
  /** The header of the group holding entries with no readable timestamp. */
  readonly unknownDay: string;
}

export const DEFAULT_TIMELINE_LIST_LABELS: TimelineListLabels = {
  showOlder: 'Show older',
  empty: 'Nothing to show yet',
  loading: 'Loading',
  error: 'This list could not be loaded.',
  retry: 'Try again',
  showDetails: 'Show details',
  hideDetails: 'Hide details',
  unknownDay: 'Date unknown',
};
