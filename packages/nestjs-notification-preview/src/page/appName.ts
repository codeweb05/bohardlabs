import {createContext, useContext} from 'react';

/** The app's name, as the page's `appName` prop gives it. */
export const AppNameContext = createContext('');

/** The app's name, for the brand, the inbox header and the phone. */
export const useAppName = (): string => useContext(AppNameContext);

const graphemes = new Intl.Segmenter(undefined, {granularity: 'grapheme'});

/**
 * The first letter of the app's name, upper-cased, for an avatar. A letter is a grapheme, so an
 * accented letter or an emoji built from several code points stays whole.
 */
export const initialOf = (name: string): string =>
  graphemes.segment(name.trim()).containing(0)?.segment.toUpperCase() ?? '';
