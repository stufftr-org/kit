/**
 * @stufftr/render - State scopes (#692): every `StrPost` and every `StrDashboard` has its own
 * state, so two posts on one page (a feed's items, two forms) don't share `/post/*`. A post's
 * scope starts with each of its fields at `/post/<id>`: its schema's `default` while composing,
 * else `null` while unset.
 */

import type { Spec } from '@json-render/core';
import { MAX_SPEC_DEPTH } from '@stufftr/manifest/envelope';
import type { ComponentLookup } from './components';

// The limits for specs from anyone are the loader's (`@stufftr/manifest/envelope`)
export { MAX_SPEC_DEPTH, MAX_SPEC_ELEMENTS, MAX_SPEC_TEXT } from '@stufftr/manifest/envelope';

/**
 * The ids of a post's fields: the field elements inside `id`, not inside another scope or
 * another field (a group's columns are its own)
 */
export function postFieldIds(spec: Spec, id: string, lookup: ComponentLookup): string[] {
  const found: string[] = [];
  const seen = new Set<string>([id]);
  const visit = (elementId: string, depth: number): void => {
    if (seen.has(elementId) || depth > MAX_SPEC_DEPTH) return;
    seen.add(elementId);
    const element = spec.elements[elementId];
    if (!element) return;
    const component = lookup(element.type);
    if (component?.field) {
      found.push(elementId);
      return;
    }
    if (component?.scope) return;
    for (const child of inside(elementId)) visit(child, depth + 1);
  };
  const inside = (elementId: string): string[] => {
    const element = spec.elements[elementId];
    return element
      ? [...(element.children ?? []), ...Object.values(element.slots ?? {}).flat()]
      : [];
  };
  for (const child of inside(id)) visit(child, 1);
  return found;
}

/**
 * A field's value before anything is typed: its schema's `default` while composing (format 2's
 * `defaultValue`), else `null`; edit and view read the values from the events
 */
export function startValue(spec: Spec | undefined, id: string, compose: boolean): unknown {
  const schema = spec?.elements[id]?.props?.schema;
  const value =
    compose && typeof schema === 'object' && schema !== null
      ? (schema as { default?: unknown }).default
      : undefined;
  return value === undefined ? null : structuredClone(value);
}

/** A post scope's starting state: every field at its `startValue` */
export const postState = (
  fieldIds: readonly string[],
  spec?: Spec,
  compose = false
): Record<string, unknown> => ({
  post: Object.fromEntries(fieldIds.map((id) => [id, startValue(spec, id, compose)])),
});

/** A post scope's values now (its `/post`), from the runtime of that scope */
export const postValues = (holder: {
  runtime?: { state: () => Record<string, unknown> };
}): Record<string, unknown> | undefined => {
  const post = holder.runtime?.state().post;
  return typeof post === 'object' && post !== null ? (post as Record<string, unknown>) : undefined;
};
