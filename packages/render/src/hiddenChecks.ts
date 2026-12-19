/**
 * @stufftr/render - A `StrPost` that hides a required field of its own with no value (Q22 on
 * #698): the setup's mistake, a warning from the loader. Its fields are the elements inside it;
 * a field's value can come from its `default` or the post's `values`.
 */

import type { Spec } from '@json-render/core';
import type { ManifestIssue } from '@stufftr/manifest/loader';

type Element = { type?: string; props?: Record<string, unknown>; children?: unknown };

const childrenOf = (element: Element | undefined): string[] =>
  Array.isArray(element?.children)
    ? element.children.filter((id): id is string => typeof id === 'string')
    : [];

/** The elements inside `id`, not itself */
function inside(spec: Spec, id: string, seen = new Set<string>()): string[] {
  const elements = spec.elements as Record<string, Element | undefined>;
  return childrenOf(elements[id]).flatMap((child) => {
    if (seen.has(child)) return [];
    seen.add(child);
    return [child, ...inside(spec, child, seen)];
  });
}

const isEmpty = (value: unknown): boolean =>
  value === undefined ||
  value === null ||
  value === '' ||
  (Array.isArray(value) && value.length === 0);

/** Warnings for the required fields a `StrPost` hides with no value; `at` points to the spec */
export function hiddenRequiredIssues(spec: Spec, at: string): ManifestIssue[] {
  const elements = spec.elements as Record<string, Element | undefined>;
  return Object.entries(elements).flatMap(([postId, post]) => {
    const hidden = post?.type === 'StrPost' ? post.props?.hideFields : undefined;
    if (!Array.isArray(hidden)) return [];
    const values = (post?.props?.values ?? {}) as Record<string, unknown>;
    return inside(spec, postId)
      .filter((id) => hidden.includes(id))
      .filter((id) => {
        const props = elements[id]?.props ?? {};
        return props.required === true && isEmpty(props.default) && isEmpty(values[id]);
      })
      .map((id) => ({
        severity: 'warning' as const,
        code: 'hidden-required',
        path: `${at}/elements/${postId}/props/hideFields`,
        detail: `${id} is required but hidden and has no value: give it a default or a value, or don't hide it`,
      }));
  });
}
