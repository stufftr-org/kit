/**
 * Which parts a `StrPost` leaves out (`hideParts`, Q18 on #698), read across shadow roots: a
 * `StrPost` the page placed gives the page's list, the `<str-render>` drawing one its host's
 * (`/host/hideParts`), a `StrPost` a spec placed the manifest's. Outer ones win in each.
 */

import { type HidePartsLists, hiddenParts } from '@stufftr/render/postParts';

type Lists = { -readonly [K in keyof HidePartsLists]: HidePartsLists[K] };

const listOf = (value: unknown): readonly string[] | undefined =>
  Array.isArray(value) ? (value as string[]) : undefined;

/** The parts hidden for this post element; `manifest` is its post type's own list, when known */
export function postHiddenParts(post: Element, manifest?: unknown): ReadonlySet<string> {
  const lists: Lists = { manifest: listOf(manifest) };
  let node: Element | null = post;
  while (node) {
    const found = node.closest('str-post-form') as (Element & { hideParts?: unknown }) | null;
    const root: Node = (found ?? node).getRootNode();
    const drawing: Element | null = root instanceof ShadowRoot ? root.host : null;
    const placed = drawing?.localName === 'str-render';
    const own = listOf(found?.hideParts);
    if (own) lists[placed ? 'manifest' : 'page'] = own;
    const host = placed ? (drawing as { host?: { hideParts?: unknown } }).host : undefined;
    const hostList = listOf(host?.hideParts);
    if (hostList) lists.host = hostList;
    node = drawing;
  }
  return hiddenParts(lists);
}
