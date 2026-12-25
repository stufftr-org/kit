/**
 * @stufftr/web/render - The relays the site lists itself (decision on #705): `relays` on the
 * element it places (`<str-dashboard relays>`, `<str-post>`, a feed). They count as allowed for
 * the page and everything drawn inside, so the reader isn't asked about them. A spec sets the same
 * property on what it places, so those elements are marked: their `relays` never count, nor
 * do those handed on inside them.
 */

// Module state: the elements a spec placed
const placed = new WeakSet<Element>();

/** Marks an element as placed by a spec, before its properties are set */
export const markPlaced = (element: Element): void => {
  placed.add(element);
};

/** The element around, across shadow roots */
const around = (element: Element): Element | null => {
  if (element.parentElement) return element.parentElement;
  const root = element.getRootNode();
  return root instanceof ShadowRoot ? root.host : null;
};

/**
 * The relays the site lists for the page `element` is in: those of the outermost element with a
 * `relays` property, which no spec placed. What is inside it got its relays from it, or from
 * the page
 */
export function siteRelays(element: Element): readonly string[] {
  let found: unknown;
  for (let at: Element | null = element; at; at = around(at)) {
    if (placed.has(at)) found = undefined;
    else if ('relays' in at) found = at.relays;
  }
  return Array.isArray(found) ? found.filter((url) => typeof url === 'string') : [];
}
