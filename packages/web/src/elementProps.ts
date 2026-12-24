/**
 * @stufftr/web/element-props - Properties given to an element from outside (`<str-render>` from a
 * spec, `@stufftr/react`'s wrappers from props), with one rule for a property given before and
 * left out now (#705): it gets the element's own value back, its class's default as a new
 * element has it (an attribute is removed), not `undefined` and not a value read before the
 * element was defined.
 */

/** A new element of each defined tag, to read its class's defaults from */
const fresh = new Map<string, Element>();

/**
 * An element's own value of a property: what a new element of its defined class has. An object
 * or list comes from an element of its own, so no two elements share one (review 6471350205)
 */
export function elementDefault(element: Element, name: string): unknown {
  const tag = element.localName;
  if (!globalThis.customElements?.get(tag)) return undefined;
  let instance = fresh.get(tag);
  if (!instance) {
    instance = element.ownerDocument.createElement(tag);
    fresh.set(tag, instance);
  }
  const value: unknown = Reflect.get(instance, name);
  if (typeof value !== 'object' || value === null) return value;
  return Reflect.get(element.ownerDocument.createElement(tag), name);
}

/** How a property or attribute is written: `undefined` for an attribute removes it */
export type SetGiven = (name: string, value: unknown) => void;

/**
 * Gives the element `properties` (only those that changed since `given`, by `same`); a name in
 * `given` and not in `properties` gets the element's own default (`elementDefault`)
 */
export function setGivenProperties(
  element: Element,
  properties: Readonly<Record<string, unknown>>,
  given: Map<string, unknown>,
  set: SetGiven,
  same: (a: unknown, b: unknown) => boolean = Object.is
): void {
  for (const name of [...given.keys()]) {
    if (name in properties) continue;
    given.delete(name);
    set(name, elementDefault(element, name));
    // Not defined yet: no value of its own left, so its class's default comes on upgrade
    if (!globalThis.customElements?.get(element.localName)) Reflect.deleteProperty(element, name);
  }
  for (const [name, value] of Object.entries(properties)) {
    if (given.has(name) && same(given.get(name), value)) continue;
    given.set(name, value);
    set(name, value);
  }
}
