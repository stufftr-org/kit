/**
 * @stufftr/ui/web - The app's theme picker, as the pages in the app reach it (#924): a page offers
 * its looks, the picker takes the ones the user adds. A `<str-theme-editor>` with `looks` is one
 * while it is in the document; the newest counts.
 */

import type { StrTheme } from '../theme';
import type { ThemePreset } from '../themeLooks';

export interface LookPicker {
  /** Whether a theme can be picked there already */
  has: (theme: StrTheme) => boolean;
  add: (look: ThemePreset) => void;
}

const pickers = new Set<LookPicker>();
const listeners = new Set<() => void>();

/** Tells the pages that the picker, or what it has, changed */
const lookPickerChanged = (): void => {
  for (const listener of [...listeners]) listener();
};

/** Makes it the app's picker; returns the function that takes it out */
export function registerLookPicker(picker: LookPicker): () => void {
  pickers.add(picker);
  lookPickerChanged();
  return () => {
    if (pickers.delete(picker)) lookPickerChanged();
  };
}

export const lookPicker = (): LookPicker | undefined => [...pickers].at(-1);

/** Called when the picker, or what it has, changed; returns the unsubscribe */
export function onLookPickerChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
