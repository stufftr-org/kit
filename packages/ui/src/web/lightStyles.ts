/**
 * Styles of an element that draws into the light DOM (`<str-search-list>`): added once to the
 * document or shadow root it is in. In a StrElement's shadow root they become that element's own
 * styles, so its style overrides keep them.
 */

import type { CSSResult } from 'lit';

const added = new WeakMap<Node, Set<CSSResult>>();

type Adopting = Element & { _adoptStyles?: (sheets: readonly CSSStyleSheet[]) => void };

export function addLightStyles(element: Element, styles: CSSResult): void {
  const root = element.getRootNode();
  const isShadow = typeof ShadowRoot !== 'undefined' && root instanceof ShadowRoot;
  if (!isShadow && !(root instanceof Document)) return;
  const done = added.get(root) ?? new Set<CSSResult>();
  if (done.has(styles)) return;
  done.add(styles);
  added.set(root, done);
  const sheet = styles.styleSheet;
  const host = isShadow ? (root.host as Adopting) : undefined;
  if (sheet && typeof host?._adoptStyles === 'function') {
    host._adoptStyles([sheet]);
  } else if (sheet && 'adoptedStyleSheets' in root) {
    root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
  } else {
    const style = element.ownerDocument.createElement('style');
    style.textContent = styles.cssText;
    (root instanceof Document ? root.head : root).append(style);
  }
}
