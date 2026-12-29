/** @stufftr/json-render-lit/web - DOM helpers of the drawing: setting values, placing elements */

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
