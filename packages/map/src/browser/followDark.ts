/**
 * @stufftr/map/browser - Whether an element is in a dark part of the page (the `dark` class of an
 * ancestor swaps the tokens and sets `color-scheme`), and when that changes: map tiles are pictures,
 * so CSS alone can't swap them
 */

const isDark = (element: Element): boolean =>
  getComputedStyle(element).colorScheme.includes('dark') || ancestorHasDark(element);

/** The element and what it is in, through shadow roots */
function* around(element: Element): Generator<Element> {
  let at: Element | null = element;
  while (at) {
    yield at;
    const root: Node = at.getRootNode();
    at = at.assignedSlot ?? at.parentElement ?? (root instanceof ShadowRoot ? root.host : null);
  }
}

/** A page may use the class without our tokens' stylesheet */
const ancestorHasDark = (element: Element): boolean =>
  [...around(element)].some((at) => at.classList.contains('dark'));

/** Calls `onChange` now and whenever it changes; returns the function that stops it */
export function followDark(element: Element, onChange: (dark: boolean) => void): () => void {
  let dark = isDark(element);
  onChange(dark);
  const observer = new MutationObserver(() => {
    const next = isDark(element);
    if (next === dark) return;
    dark = next;
    onChange(dark);
  });
  for (const at of around(element)) {
    observer.observe(at, { attributes: true, attributeFilter: ['class', 'style'] });
  }
  return () => observer.disconnect();
}
