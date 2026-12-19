/**
 * @stufftr/render - Checks of a spec that json-render's own don't make (#694):
 *
 * - `visible`: json-render's strict condition shape (known operators only), JSON Pointers that
 *   parse, and inside a post only its own state (`/post/…`) and the host's (`/host/…`);
 * - `checks`: each check's `type` is a function the renderer has (json-render's, `rule`, or the
 *   app's own).
 */

import {
  builtInValidationFunctions,
  type Spec,
  VisibilityConditionStrictSchema,
} from '@json-render/core';
import { HOST_PATH } from './runtime';
import type { SpecIssue } from './validate';

/** The element type of a post scope */
const POST = 'StrPost';

/** The check functions every spec may name: json-render's and `rule` (a manifest's rule) */
export const CHECK_TYPES: readonly string[] = [...Object.keys(builtInValidationFunctions), 'rule'];

const POINTER = /^(\/([^~/]|~[01])*)*$/;

const pointer = (...segments: Array<string | number>): string =>
  segments.map((s) => `/${String(s).replaceAll('~', '~0').replaceAll('/', '~1')}`).join('');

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
  const inside = new Set<string>();
  const seen = new Set<string>();
  const walk = (id: string, post: boolean) => {
    const element = spec.elements[id];
    if (!element || seen.has(id)) return;
    seen.add(id);
    if (post) inside.add(id);
    const below = post || element.type === POST;
    for (const child of [
      ...(element.children ?? []),
      ...Object.values(element.slots ?? {}).flat(),
    ]) {
      walk(child, below);
    }
  };
  walk(spec.root, false);
  return inside;
}

const ownPath = (path: string) =>
  path === '/post' ||
  path.startsWith('/post/') ||
  path === HOST_PATH ||
  path.startsWith(`${HOST_PATH}/`);

function visibleIssues(spec: Spec, posts: ReadonlySet<string>): SpecIssue[] {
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
      if (posts.has(id) && !ownPath(state)) {
        const message = `"${state}" is outside the post: only /post/… and /host/… are read there`;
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
