/**
 * @stufftr/ui/web/theme - Puts a theme (`StrTheme`) on the page, or on a part of it
 */

import { followColorScheme } from '../browser/colorScheme';
import { registerStyles } from '../styleOverrides';
import { parseTheme, type StrTheme, themeCss } from '../theme';
import { refreshIgnite } from './ignite/scope';
import { installTokens } from './styles';

let count = 0;

/**
 * Applies a theme to the page, or to `target` and what's in it; returns the function that takes it
 * off again. The theme may come from anyone: it is checked (`parseTheme`). A font it names has to
 * be loaded by the page. Parts are styled in the page and in components inside components.
 */
export function applyTheme(
  input: StrTheme,
  target: HTMLElement = document.documentElement
): () => void {
  const doc = target.ownerDocument;
  const theme = parseTheme(input);
  const whole = target === doc.documentElement;
  installTokens(doc);

  const marker = `str-themed-${++count}`;
  if (!whole) target.classList.add(marker);
  const style = doc.createElement('style');
  style.dataset.strTheme = '';
  style.textContent = themeCss(theme, whole ? ':root' : `.${marker}`);
  const root = target.getRootNode();
  (root instanceof ShadowRoot ? root : doc.head).appendChild(style);

  // Components inside components: the parts' rules in every shadow root too
  const nested = whole && theme.parts ? themeCss({ parts: theme.parts }) : '';
  const removeNested = nested ? registerStyles('*', nested) : undefined;

  // Taken off, the theme leaves light or dark as it found it
  const wasDark = target.classList.contains('dark');
  const stopScheme = theme.scheme
    ? followColorScheme(theme.scheme === 'auto' ? 'system' : theme.scheme, target)
    : undefined;
  refreshIgnite();

  return () => {
    if (stopScheme) {
      stopScheme();
      target.classList.toggle('dark', wasDark);
    }
    removeNested?.();
    style.remove();
    target.classList.remove(marker);
    refreshIgnite();
  };
}

const pageThemes = new WeakMap<Document, () => void>();

/**
 * Puts the page's theme on: the one that stays when the editor that set it leaves
 * (`<str-theme-editor apply="page">`). One per document: it replaces the page theme put on before.
 * Returns the function that takes it off, while it is still the page's.
 */
export function applyPageTheme(input: StrTheme, doc: Document = document): () => void {
  pageThemes.get(doc)?.();
  const remove = applyTheme(input, doc.documentElement);
  const off = (): void => {
    if (pageThemes.get(doc) !== off) return;
    pageThemes.delete(doc);
    remove();
  };
  pageThemes.set(doc, off);
  return off;
}
