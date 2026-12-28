/**
 * @stufftr/render - Checks of a spec that json-render's own don't make (#694):
 *
 * - `visible`: json-render's strict condition shape (known operators only), JSON Pointers that
 *   parse, and inside a post only its own state (`/post/…`), the host's (`/host/…`) and what an
 *   element of the post writes (`$bindState`, e.g. whether a `StrDisclosure` is open); a group's
 *   field reads the other fields of its row with `$item`, not at `/post/…` (#907);
 * - `checks`: each check's `type` is a function the renderer has (json-render's, `rule`, or the
 *   app's own).
 */

import {
  builtInValidationFunctions,
  type Spec,
  VisibilityConditionStrictSchema,
} from '@json-render/core';
import { pointer } from '@stufftr/core/helpers/json';
import { isFieldElement, POST_TYPE, placedIds, subtree } from '@stufftr/manifest/envelopeFields';
import { HOST_PATH } from './runtime';
import type { SpecIssue } from './validate';

/** The check functions every spec may name: json-render's and `rule` (a manifest's rule) */
export const CHECK_TYPES: readonly string[] = [...Object.keys(builtInValidationFunctions), 'rule'];

const POINTER = /^(\/([^~/]|~[01])*)*$/;

/** The state paths a condition reads (`$state`) */
export function conditionPaths(condition: unknown): string[] {
  if (Array.isArray(condition)) return condition.flatMap(conditionPaths);
  if (condition === null || typeof condition !== 'object') return [];
  return Object.entries(condition).flatMap(([key, value]) =>
    key === '$state' && typeof value === 'string' ? [value] : conditionPaths(value)
  );
}

/** The elements inside a post (below a `StrPost`, not the post itself) */
export function inPost(spec: Spec): Set<string> {
  const posts = subtree(spec, spec.root).filter((id) => spec.elements[id]?.type === POST_TYPE);
  return new Set(posts.flatMap((post) => subtree(spec, post).slice(1)));
}

/** The fields of the group each field is in (the nearest field around it), by the field's id */
export function groupSiblings(spec: Spec): Map<string, ReadonlySet<string>> {
  const found = new Map<string, ReadonlySet<string>>();
  const isField = (id: string) => isFieldElement(spec.elements[id]);
  for (const [id, element] of Object.entries(spec.elements)) {
    if (!isFieldElement(element) || placedIds(element).length === 0) continue;
    // Not below a field in the group: a nested group's fields are its own
    const enter = (_: unknown, at: string, depth: number) => depth === 0 || !isField(at);
    const fields = new Set(subtree(spec, id, enter).slice(1).filter(isField));
    for (const field of fields) found.set(field, fields);
  }
  return found;
}

const ownPath = (path: string) =>
  path === '/post' ||
  path.startsWith('/post/') ||
  path === HOST_PATH ||
  path.startsWith(`${HOST_PATH}/`);

/** The state paths the props of `ids` write (`$bindState`) */
const boundPaths = (spec: Spec, ids: ReadonlySet<string>): Set<unknown> =>
  new Set(
    [...ids].flatMap((id) =>
      Object.values(spec.elements[id]?.props ?? {}).map(
        (value) => (value as { $bindState?: unknown } | null)?.$bindState
      )
    )
  );

function visibleIssues(spec: Spec, posts: ReadonlySet<string>): SpecIssue[] {
  const siblings = groupSiblings(spec);
  const bound = boundPaths(spec, posts);
  return Object.entries(spec.elements).flatMap(([id, element]) => {
    if (element.visible === undefined) return [];
    const path = pointer('elements', id, 'visible');
    if (!VisibilityConditionStrictSchema.safeParse(element.visible).success) {
      return [
        {
          severity: 'presentation' as const,
          code: 'visible',
          path,
          message: 'Not a visibility condition',
        },
      ];
    }
    return conditionPaths(element.visible).flatMap((state) => {
      if (!POINTER.test(state)) {
        return [
          {
            severity: 'presentation' as const,
            code: 'visible-path',
            path,
            message: `"${state}" isn't a JSON Pointer`,
          },
        ];
      }
      if (posts.has(id) && !ownPath(state) && !bound.has(state)) {
        const message = `"${state}" is outside the post: only /post/…, /host/… and what its elements bind are read there`;
        return [{ severity: 'presentation' as const, code: 'visible-path', path, message }];
      }
      const inRow = state.startsWith('/post/') ? state.slice('/post/'.length) : '';
      if (siblings.get(id)?.has(inRow)) {
        const message = `"${inRow}" is a field of the same group: read its row's with { "$item": "${inRow}" }`;
        return [{ severity: 'presentation' as const, code: 'visible-path', path, message }];
      }
      return [];
    });
  });
}

function checkTypeIssues(spec: Spec, known: ReadonlySet<string>): SpecIssue[] {
  return Object.entries(spec.elements).flatMap(([id, element]) => {
    const checks = (element.props as { checks?: unknown } | undefined)?.checks;
    if (!Array.isArray(checks)) return [];
    return checks.flatMap((check, i) => {
      const type = (check as { type?: unknown } | null)?.type;
      return typeof type === 'string' && known.has(type)
        ? []
        : [
            {
              severity: 'event' as const,
              code: 'check-type',
              path: pointer('elements', id, 'props', 'checks', i, 'type'),
              message: `No check "${String(type)}"`,
            },
          ];
    });
  });
}

/** A spec's `visible` and `checks` problems; `checks` names the app's own check functions */
export function conditionIssues(spec: Spec, checks: readonly string[] = []): SpecIssue[] {
  return [
    ...visibleIssues(spec, inPost(spec)),
    ...checkTypeIssues(spec, new Set([...CHECK_TYPES, ...checks])),
  ];
}
