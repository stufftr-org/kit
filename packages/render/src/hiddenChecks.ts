/**
 * @stufftr/render - A `StrPost` that hides a required field of its own with no value (Q22 on
 * #698): the setup's mistake, a warning from the loader. Its fields are the elements inside it;
 * a field's value can come from its schema's `default` or the post's `values`.
 */

import type { Spec } from '@json-render/core';
import { isEmptyValue } from '@stufftr/core/helpers/values';
import { POST_TYPE, subtree } from '@stufftr/manifest/envelopeFields';
import type { ManifestIssue } from '@stufftr/manifest/loader';

/** Warnings for the required fields a `StrPost` hides with no value; `at` points to the spec */
export function hiddenRequiredIssues(spec: Spec, at: string): ManifestIssue[] {
  return Object.entries(spec.elements).flatMap(([postId, post]) => {
    const hidden = post.type === POST_TYPE ? post.props?.hideFields : undefined;
    if (!Array.isArray(hidden)) return [];
    const values = (post.props?.values ?? {}) as Record<string, unknown>;
    // Its fields: the elements inside it, in its children and slots
    return subtree(spec, postId)
      .slice(1)
      .filter((id) => hidden.includes(id))
      .filter((id) => {
        const props = (spec.elements[id]?.props ?? {}) as Record<string, unknown>;
        const schema = props.schema as { default?: unknown } | undefined;
        return props.required === true && isEmptyValue(schema?.default) && isEmptyValue(values[id]);
      })
      .map((id) => ({
        severity: 'warning' as const,
        code: 'hidden-required',
        path: `${at}/elements/${postId}/props/hideFields`,
        detail: `${id} is required but hidden and has no value: give it a default or a value, or don't hide it`,
      }));
  });
}
