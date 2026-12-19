/**
 * @stufftr/ui - The app's locale (a BCP 47 tag, `cs`, `pt-BR`)
 *
 * An app that lets the user choose a language sets it here; components that format dates or show
 * a library's own texts follow it. Without one they follow the page (`lang`) and the browser. Our
 * own texts are in the components' messages objects.
 */

import { createListeners } from './listeners';

// Module state: the locale the app chose
let current: string | undefined;
const listeners = createListeners();

/** The tag as `Intl` writes it, undefined if it isn't one */
const canonical = (tag: string): string | undefined => {
  try {
    return Intl.getCanonicalLocales(tag)[0];
  } catch {
    return undefined;
  }
};

/** Sets the app's locale; `undefined` (or a tag that isn't one) follows the page again */
export const setLocale = (tag: string | undefined): void => {
  const next = tag ? canonical(tag) : undefined;
  if (next === current) return;
  current = next;
  listeners.notify();
};

export const getLocale = (): string | undefined => current;

/** Called after every change; returns the function that stops it */
export const onLocaleChange = listeners.add;
