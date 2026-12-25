/**
 * @stufftr/ui - Copying text to the clipboard, where the browser has one (`<str-copy>` of `/web`
 * builds on it). Without a clipboard (a server, an old browser) nothing is copied.
 */

/** Copies text to the clipboard; false when the browser refuses or has no clipboard */
export const copyText = async (text: string): Promise<boolean> => {
  if (typeof navigator === 'undefined' || !navigator.clipboard) return false;
  return navigator.clipboard
    .writeText(text)
    .then(() => true)
    .catch(() => false);
};
