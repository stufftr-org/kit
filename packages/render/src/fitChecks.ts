/**
 * @stufftr/render - Components placed where they don't fit (#698, Q11): a component meant for
 * some posts (`fits: { kinds }` in its registry entry, e.g. a wiki page's infobox for 30818) placed
 * in a post type that publishes none of those kinds gets a warning, `component-fit`. It is still
 * drawn: the composer shows the warning, the manifest stays valid.
 */

import type { Spec } from '@json-render/core';
import type { BuiltCatalog } from './catalog';
import type { SpecIssue } from './validate';

const POST_TYPE = 'StrPost';

type Element = Spec['elements'][string];

const kindsOf = (value: unknown): number[] =>
  Array.isArray(value)
    ? value.flatMap((item) => {
        const kind = (item as { kind?: unknown } | null)?.kind;
        const kinds = (item as { kinds?: unknown } | null)?.kinds;
        return [
          ...(typeof kind === 'number' ? [kind] : []),
          ...(Array.isArray(kinds) ? kinds.filter((k): k is number => typeof k === 'number') : []),
        ];
      })
    : [];

/** The elements inside one, depth first (each once), not inside another post */
function inside(spec: Spec, id: string): string[] {
  const found: string[] = [];
  const seen = new Set([id]);
  const visit = (elementId: string) => {
    const element = spec.elements[elementId] as Element | undefined;
    if (!element) return;
    const slots = Object.values((element as { slots?: Record<string, string[]> }).slots ?? {});
    for (const child of [...(element.children ?? []), ...slots.flat()]) {
      if (seen.has(child)) continue;
      seen.add(child);
      found.push(child);
      if ((spec.elements[child] as Element | undefined)?.type !== POST_TYPE) visit(child);
    }
  };
  visit(id);
  return found;
}

/** The kinds a post type publishes: its formats' kinds and its fields' `mapTo` kinds */
function postKinds(spec: Spec, post: string, elements: readonly string[]): Set<number> {
  const props = (id: string) =>
    ((spec.elements[id] as Element | undefined)?.props ?? {}) as Record<string, unknown>;
  return new Set([
    ...kindsOf(props(post).publishFormats),
    ...elements.flatMap((id) => kindsOf(props(id).mapTo)),
  ]);
}

/** A warning for each component placed in a post type that publishes none of the kinds it fits */
export function fitIssues(spec: Spec, built: BuiltCatalog): SpecIssue[] {
  return Object.entries(spec.elements ?? {}).flatMap(([post, element]) => {
    if (element.type !== POST_TYPE) return [];
    const elements = inside(spec, post);
    const kinds = postKinds(spec, post, elements);
    if (kinds.size === 0) return [];
    return elements.flatMap((id) => {
      const type = (spec.elements[id] as Element | undefined)?.type ?? '';
      const fits = built.entries.get(type)?.fits;
      if (!fits || fits.kinds.some((kind) => kinds.has(kind))) return [];
      return [
        {
          severity: 'warning' as const,
          code: 'component-fit',
          path: `/elements/${id}`,
          detail: type,
          message: `meant for posts of kind ${fits.kinds.join(', ')}; this post type publishes ${[...kinds].join(', ')}`,
        },
      ];
    });
  });
}
