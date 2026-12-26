/**
 * @stufftr/ui/browser - Apply a color scheme to the page
 */

import { type ColorScheme, isDarkScheme } from '../colorScheme';

/**
 * Pass a scheme to nostr-shard-signer's sign-in widget, if the page has it: it's a frame, so the
 * `dark` class doesn't reach it. `followColorScheme` does this for the whole page; call it yourself
 * once the signer's script has loaded, if that's after the scheme was applied.
 */
export const setSignerColorScheme = (scheme: ColorScheme): void => {
  const { NostrBridge } = globalThis as {
    NostrBridge?: { setTheme?: (theme: 'auto' | 'light' | 'dark') => void };
  };
  NostrBridge?.setTheme?.(scheme === 'system' ? 'auto' : scheme);
};

/**
 * Put the `dark` class on `target` (default `document.documentElement`) for a scheme, and for
 * `'system'` keep following the system setting. For the whole page, the sign-in widget gets the
 * scheme too. Returns a function that stops following.
 */
export const followColorScheme = (
  scheme: ColorScheme,
  target: Element | undefined = globalThis.document?.documentElement
): (() => void) => {
  if (!target) return () => {};
  if (target === globalThis.document?.documentElement) setSignerColorScheme(scheme);
  const query = globalThis.matchMedia?.('(prefers-color-scheme: dark)');
  const apply = () => {
    target.classList.toggle('dark', isDarkScheme(scheme, query?.matches ?? false));
  };
  apply();
  if (scheme !== 'system' || !query) return () => {};
  query.addEventListener('change', apply);
  return () => query.removeEventListener('change', apply);
};
