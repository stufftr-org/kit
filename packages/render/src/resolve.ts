/**
 * @stufftr/render - One element of a spec as it is now (#692): json-render-lit's `resolveElement`,
 * with a field (an element whose component holds a post value) bound implicitly by its id: its
 * `value` is `/post/<id>` in its `StrPost`'s state scope, and it writes there.
 */

import type { PropResolutionContext, Spec } from '@json-render/core';
import { escapePointer } from '@stufftr/core/helpers/json';
import { type ResolvedElement, resolveElement as resolve } from '@stufftr/json-render-lit/resolve';
import type { RepeatScope } from './runtime';

export type { Placed, ResolvedElement } from '@stufftr/json-render-lit/resolve';

/** A field's value in its post's state scope: `/post/<id>` */
export const fieldPath = (id: string): string => `/post/${escapePointer(id)}`;

/** What binds a field to its post: its `value` at `/post/<id>` */
export const fieldBinding = (id: string): Record<string, string> => ({ value: fieldPath(id) });

/**
 * The element `id` of `spec` now; `undefined` when it doesn't exist or is hidden. `ctx` is the
 * runtime's context for `scope` (its state, functions and the repeat it is in). `field`: the
 * element is a field, bound to `/post/<id>`
 */
export const resolveElement = (
  spec: Spec,
  id: string,
  ctx: PropResolutionContext,
  scope?: RepeatScope,
  options: { field?: boolean } = {}
): ResolvedElement | undefined =>
  resolve(spec, id, ctx, scope, options.field ? fieldBinding(id) : {});
