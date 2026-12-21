/**
 * Loading Ignite UI on demand: a wrapper asks for its piece when it's first on a page, so pages
 * without one don't download the library. Until then (or if it can't load) the wrapper shows its
 * content without the behaviour.
 */

import { getLocale, onLocaleChange } from '../../locale';

const pieces = {
  split: () => import('./split'),
  drawer: () => import('./drawer'),
  tabs: () => import('./tabs'),
  datePicker: () => import('./datePicker'),
  combo: () => import('./combo'),
  tree: () => import('./tree'),
  expansionPanel: () => import('./expansionPanel'),
};

export type IgnitePiece = keyof typeof pieces;

/** The app's locale (`setLocale`), else the browser's, for the library's own texts and dates */
const currentLocale = (): string | undefined => getLocale() ?? globalThis.navigator?.language;

// Module state: following the locale starts with the first piece (they share the library's setting)
let follows = false;
const followLocale = (setLibraryLocale: (locale: string) => void): void => {
  if (follows) return;
  follows = true;
  const apply = (): void => {
    const locale = currentLocale();
    if (locale) setLibraryLocale(locale);
  };
  apply();
  onLocaleChange(apply);
};

/** Loads a piece and gives the library's styles; undefined if it couldn't (offline, blocked) */
export const loadIgnite = (piece: IgnitePiece): Promise<CSSStyleSheet[] | undefined> =>
  pieces[piece]().then(
    ({ setLibraryLocale, igniteStyles }) => {
      followLocale(setLibraryLocale);
      return igniteStyles.flatMap((style) => style.styleSheet ?? []);
    },
    (error: unknown) => {
      console.warn(`Couldn't load the ${piece} component`, error);
      return undefined;
    }
  );
