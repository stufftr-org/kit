/** @stufftr/render/web - DOM helpers of <str-render>: setting values, placing drawn elements */

/** Whether a property's new value is the one set before (objects by their JSON) */
export const sameValue = (a: unknown, b: unknown): boolean =>
  a === b || (typeof a === 'object' && JSON.stringify(a) === JSON.stringify(b));

/** Sets an attribute from a value: none for `undefined`, `null` and `false`, empty for `true` */
export function setAttribute(element: Element, name: string, value: unknown): void {
  if (value === undefined || value === null || value === false) element.removeAttribute(name);
  else element.setAttribute(name, value === true ? '' : String(value));
}

/**
 * Puts `nodes` in `parent` in order, removing the elements drawn there before (`drawn`) and not
 * now; other children (an element's own) stay
 */
export function placeNodes(
  parent: Element,
  nodes: readonly Element[],
  drawn: (element: Element) => boolean
): void {
  const wanted = new Set(nodes);
  for (const child of [...parent.children]) {
    if (drawn(child) && !wanted.has(child)) child.remove();
  }
  let before: ChildNode | null = parent.firstChild;
  for (const node of nodes) {
    if (node === before) before = node.nextSibling;
    else parent.insertBefore(node, before);
  }
}
