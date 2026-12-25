/**
 * @stufftr/render - What drawing a spec needs of it without checking it (Q24 on #698): the types
 * it uses, their stubs loaded, and whether a value is a json-render expression. No Zod.
 */

import type { Spec } from '@json-render/core';
import type { BuiltCatalog } from './catalog';

const EXPRESSION_KEYS = new Set([
  '$state',
  '$bindState',
  '$bindItem',
  '$item',
  '$index',
  '$cond',
  '$computed',
  '$template',
]);

/** Whether a value is or holds a json-render expression */
export const hasExpression = (value: unknown): boolean => {
  if (Array.isArray(value)) return value.some(hasExpression);
  if (value === null || typeof value !== 'object') return false;
  return Object.entries(value).some(
    ([key, inner]) => EXPRESSION_KEYS.has(key) || hasExpression(inner)
  );
};

/** The element types a spec uses */
export const specTypes = (spec: Spec): string[] => [
  ...new Set(Object.values(spec.elements ?? {}).map((element) => element.type)),
];

/**
 * Loads the stubs of the types a spec uses (their contracts register when they load); a type the
 * app has no component for stays unknown: drawing shows it as "can't be shown here", checking
 * reports it
 */
export async function loadSpecTypes(spec: Spec, built: BuiltCatalog): Promise<void> {
  await Promise.all(
    specTypes(spec).map((type) =>
      built.stubs
        .get(type)
        ?.load()
        .catch(() => undefined)
    )
  );
}
