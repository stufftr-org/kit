/**
 * @stufftr/render - A post type placed inline in a dashboard (#701, Q36): `<address>#<element id>`
 * names a `StrPost` element of the dashboard at that address. Its subtree, with the envelope's
 * `fields` its elements take and its `rules`, is given as a post type of its own, like a published
 * post manifest. Parents (`extends`) are merged before, so a part can come from one.
 */

import type { Result } from '@stufftr/core/helpers/result';
import type { Envelope } from '@stufftr/manifest/envelope';
import { subtree } from '@stufftr/manifest/envelopeFields';

interface PartElement {
  type?: string;
  props?: Record<string, unknown>;
  children?: string[];
  slots?: Record<string, string[]>;
}

/** The element ids of a subtree: the element and everything it places, in children and slots */
const subtreeIds = (elements: Record<string, PartElement>, root: string): Set<string> =>
  new Set(subtree({ elements }, root).filter((id) => elements[id]));

/**
 * The post type a dashboard places as its element `part`: an envelope whose body is the
 * `StrPost` element's subtree. `not-found` when no body has that element, `not-a-post` when it
 * isn't a `StrPost`
 */
export function postTypePart(
  dashboard: Envelope,
  part: string
): Result<Envelope, 'not-found' | 'not-a-post'> {
  const entry = dashboard.body.find(
    (body) => (body.spec as { elements?: Record<string, PartElement> }).elements?.[part]
  );
  const spec = entry?.spec as
    | { elements: Record<string, PartElement>; state?: Record<string, unknown> }
    | undefined;
  const element = spec?.elements[part];
  if (!entry || !spec || !element) return { success: false, error: 'not-found' };
  if (element.type !== 'StrPost') return { success: false, error: 'not-a-post' };
  const ids = subtreeIds(spec.elements, part);
  const elements = Object.fromEntries(Object.entries(spec.elements).filter(([id]) => ids.has(id)));
  const fields = dashboard.fields?.filter((field) => ids.has(field.id));
  const title = element.props?.title;
  return {
    success: true,
    data: {
      ...(dashboard.$schema ? { $schema: dashboard.$schema } : {}),
      id: `${dashboard.id}#${part}`,
      version: dashboard.version,
      metadata: {
        ...dashboard.metadata,
        ...(typeof title === 'string' ? { name: title } : {}),
      },
      ...(fields?.length ? { fields } : {}),
      ...(dashboard.rules?.length ? { rules: dashboard.rules } : {}),
      ...(dashboard.components ? { components: dashboard.components } : {}),
      body: [
        {
          format: entry.format,
          spec: {
            root: part,
            elements,
            ...(spec.state ? { state: spec.state } : {}),
          } as unknown as Envelope['body'][number]['spec'],
        },
      ],
    },
  };
}

/**
 * The post types a dashboard places inline: `StrPost` elements with children and no `postType`,
 * not the body's root (a plain post type is its root `StrPost`, already its own; #691)
 */
export function inlinePostTypes(dashboard: Envelope): { id: string; title?: string }[] {
  return dashboard.body.flatMap((entry) =>
    Object.entries((entry.spec as { elements?: Record<string, PartElement> }).elements ?? {})
      .filter(
        ([id, element]) =>
          id !== (entry.spec as { root?: string }).root &&
          element.type === 'StrPost' &&
          (element.children?.length ?? 0) > 0 &&
          element.props?.postType === undefined
      )
      .map(([id, element]) => {
        const title = element.props?.title;
        return typeof title === 'string' ? { id, title } : { id };
      })
  );
}

/** The dashboard's inline post types as post types of their own, by element id (#799) */
export const inlineParts = (dashboard: Envelope): Record<string, Envelope> =>
  Object.fromEntries(
    inlinePostTypes(dashboard).flatMap(({ id }) => {
      const part = postTypePart(dashboard, id);
      return part.success ? [[id, part.data]] : [];
    })
  );

/**
 * An inline post type as a manifest of its own, to publish (#701): `postTypePart`'s, with the id
 * `<dashboard id>-<element id>`
 */
export function partAsManifest(
  dashboard: Envelope,
  part: string
): Result<Envelope, 'not-found' | 'not-a-post'> {
  const found = postTypePart(dashboard, part);
  return found.success
    ? { success: true, data: { ...found.data, id: `${dashboard.id}-${part}` } }
    : found;
}

/**
 * The dashboard once its inline post type `part` is published at `address`: the element names it
 * (`postType`) instead of holding it, its subtree and the fields only it took are gone
 */
export function withPartPublished(dashboard: Envelope, part: string, address: string): Envelope {
  const entry = dashboard.body.find(
    (body) => (body.spec as { elements?: Record<string, PartElement> }).elements?.[part]
  );
  const spec = entry?.spec as { elements: Record<string, PartElement> } | undefined;
  const element = spec?.elements[part];
  if (!entry || !spec || !element) return dashboard;
  const moved = subtreeIds(spec.elements, part);
  moved.delete(part);
  const elements = Object.fromEntries(
    Object.entries(spec.elements)
      .filter(([id]) => !moved.has(id))
      .map(([id, el]) => {
        if (id !== part) return [id, el];
        // The part's subtree moved to the published post type: it places nothing here
        const { slots: _moved, ...rest } = el;
        return [id, { ...rest, props: { ...el.props, postType: address }, children: [] }];
      })
  );
  const kept = new Set(Object.keys(elements));
  const fields = dashboard.fields?.filter((field) => !moved.has(field.id) || kept.has(field.id));
  return {
    ...dashboard,
    ...(fields ? { fields } : {}),
    body: dashboard.body.map((body) =>
      body === entry
        ? { ...body, spec: { ...spec, elements } as unknown as typeof body.spec }
        : body
    ),
  };
}
