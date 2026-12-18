/**
 * @stufftr/render - Editing a spec (#697): pure functions over a body's spec, for composers.
 * Each returns a new spec, or why it can't: an id in use, an element that isn't there, a move
 * into itself. Element ids are field ids (#690), so a new id is checked against them all.
 */

import type { Result } from '@stufftr/core/helpers/result';
import type { Spec, SpecElement } from '@stufftr/manifest/envelope';

export type EditCode =
  | 'bad-id'
  | 'duplicate-id'
  | 'unknown-element'
  | 'unknown-parent'
  | 'cycle'
  | 'root';

export interface EditError {
  code: EditCode;
  /** The element id it's about */
  id: string;
}

export type EditResult = Result<Spec, EditError>;

/** Where an element sits: its parent's `children`, or a slot of it */
export interface Place {
  parent: string;
  /** A slot's name; none: `children` */
  slot?: string;
  /** Its index there; none: the end */
  index?: number;
}

/** The keys of an element a composer edits besides `props` */
export const ELEMENT_KEYS = ['visible', 'repeat', 'on'] as const;
export type ElementKey = (typeof ELEMENT_KEYS)[number];

/** An id an element may have: a JSON Pointer segment and a field id (letters, digits, `_`, `-`) */
export const ELEMENT_ID_PATTERN = /^[A-Za-z][A-Za-z0-9_-]{0,63}$/;

const ok = (data: Spec): EditResult => ({ success: true, data });
const fail = (code: EditCode, id: string): EditResult => ({ success: false, error: { code, id } });

/** The ids an element places: its children, then each slot's */
export const placedIn = (element: SpecElement | undefined): string[] => [
  ...(element?.children ?? []),
  ...Object.values(element?.slots ?? {}).flat(),
];

/** Where an element is placed (the first place, if more than one) */
export function placeOf(spec: Spec, id: string): Place | undefined {
  for (const [parent, element] of Object.entries(spec.elements)) {
    const index = element.children?.indexOf(id) ?? -1;
    if (index >= 0) return { parent, index };
    for (const [slot, ids] of Object.entries(element.slots ?? {})) {
      if (ids.includes(id)) return { parent, slot, index: ids.indexOf(id) };
    }
  }
  return undefined;
}

/** An element and every element under it */
export function subtree(spec: Spec, id: string, seen = new Set<string>()): string[] {
  if (seen.has(id)) return [];
  seen.add(id);
  return [id, ...placedIn(spec.elements[id]).flatMap((child) => subtree(spec, child, seen))];
}

const withElement = (spec: Spec, id: string, element: SpecElement): Spec => ({
  ...spec,
  elements: { ...spec.elements, [id]: element },
});

/** The ids at a place, with `id` put at its index */
function inserted(ids: readonly string[], id: string, index?: number): string[] {
  const at = index === undefined ? ids.length : Math.max(0, Math.min(index, ids.length));
  return [...ids.slice(0, at), id, ...ids.slice(at)];
}

/** The element with `id` placed at `place` (in `children`, or a slot) */
function placed(element: SpecElement, id: string, place: Place): SpecElement {
  if (place.slot === undefined) {
    return { ...element, children: inserted(element.children ?? [], id, place.index) };
  }
  const slots = element.slots ?? {};
  return {
    ...element,
    slots: { ...slots, [place.slot]: inserted(slots[place.slot] ?? [], id, place.index) },
  };
}

/** The element without `ids` in its children and slots */
function without(element: SpecElement, ids: ReadonlySet<string>): SpecElement {
  const keep = (list: readonly string[]) => list.filter((id) => !ids.has(id));
  return {
    ...element,
    ...(element.children ? { children: keep(element.children) } : {}),
    ...(element.slots
      ? {
          slots: Object.fromEntries(
            Object.entries(element.slots).map(([slot, list]) => [slot, keep(list)])
          ),
        }
      : {}),
  };
}

/** Adds an element of `type` with `id` at `place` */
export function addElement(
  spec: Spec,
  id: string,
  type: string,
  place: Place,
  props: Record<string, unknown> = {}
): EditResult {
  if (!ELEMENT_ID_PATTERN.test(id)) return fail('bad-id', id);
  if (spec.elements[id]) return fail('duplicate-id', id);
  const parent = spec.elements[place.parent];
  if (!parent) return fail('unknown-parent', place.parent);
  const added = withElement(spec, id, { type, props, children: [] });
  return ok(withElement(added, place.parent, placed(parent, id, place)));
}

/** Removes an element and everything under it that isn't placed elsewhere too */
export function removeElement(spec: Spec, id: string): EditResult {
  if (!spec.elements[id]) return fail('unknown-element', id);
  if (spec.root === id) return fail('root', id);
  const gone = new Set(subtree(spec, id));
  const kept = Object.entries(spec.elements).filter(([key]) => !gone.has(key));
  // An element under it that something kept also places stays
  const elsewhere = new Set(kept.flatMap(([, element]) => placedIn(element)));
  for (const key of [...gone]) if (key !== id && elsewhere.has(key)) gone.delete(key);
  const elements = Object.fromEntries(
    Object.entries(spec.elements)
      .filter(([key]) => !gone.has(key))
      .map(([key, element]) => [key, without(element, new Set([id]))])
  );
  return ok({ ...spec, elements });
}

/** Moves an element to another place, or to another index of the same one */
export function moveElement(spec: Spec, id: string, place: Place): EditResult {
  if (!spec.elements[id]) return fail('unknown-element', id);
  if (spec.root === id) return fail('root', id);
  if (!spec.elements[place.parent]) return fail('unknown-parent', place.parent);
  if (subtree(spec, id).includes(place.parent)) return fail('cycle', id);
  const from = placeOf(spec, id);
  const taken = Object.fromEntries(
    Object.entries(spec.elements).map(([key, element]) => [key, without(element, new Set([id]))])
  );
  const parent = taken[place.parent] as SpecElement;
  // In the same list, the index is where it goes once it's out
  const sameList = from && from.parent === place.parent && from.slot === place.slot;
  const index =
    sameList && place.index !== undefined && from.index !== undefined && from.index < place.index
      ? place.index - 1
      : place.index;
  return ok({
    ...spec,
    elements: { ...taken, [place.parent]: placed(parent, id, { ...place, index }) },
  });
}

/** Sets a prop (`undefined` removes it) */
export function setProp(spec: Spec, id: string, name: string, value: unknown): EditResult {
  const element = spec.elements[id];
  if (!element) return fail('unknown-element', id);
  const { [name]: _old, ...rest } = element.props ?? {};
  return ok(
    withElement(spec, id, {
      ...element,
      props: value === undefined ? rest : { ...rest, [name]: value },
    })
  );
}

/** Sets `visible`, `repeat` or `on` (`undefined` removes it) */
export function setElementKey(spec: Spec, id: string, key: ElementKey, value: unknown): EditResult {
  const element = spec.elements[id];
  if (!element) return fail('unknown-element', id);
  const { [key]: _old, ...rest } = element;
  return ok(
    withElement(spec, id, (value === undefined ? rest : { ...rest, [key]: value }) as SpecElement)
  );
}

/** A free id for a new element of `type`: `stars`, `stars-2`, … */
export function freeId(spec: Spec, type: string): string {
  const base =
    type
      .replace(/^Str/, '')
      .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
      .toLowerCase() || 'element';
  if (!spec.elements[base]) return base;
  let n = 2;
  while (spec.elements[`${base}-${n}`]) n++;
  return `${base}-${n}`;
}
