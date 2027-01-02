/**
 * @stufftr/render - `composeLinked` (#698): "Add" beside a list on an entity page, a post of
 * another type linking the viewed page and the pages it links (format 2's section `add` with its
 * `also`). The logic: what the action asks for, from its params, `/host/event` and the viewed
 * post's values, and what the composer starts with. `<str-render>` dispatches it as
 * `str-compose-linked`; `<str-compose-linked>` (`/web`) opens the composer.
 *
 * Its params: `{ manifest, links: [{ from, to?, checked? }] }`. `from` is `"page"` (the viewed
 * page) or a field of the viewed page's post type, whose linked pages are offered; `to` is the new
 * post's field the page fills, without it an extra `a` tag; `checked`: ticked to start with. Each
 * page is offered once, the viewed page first. `copy: [{ from, to }]` fills fields of the new post
 * with what the viewed one says: `"page.id"`, the id of the version viewed, or a field's value.
 */

import { parseAddress } from '@stufftr/core/nostr/address';
import { refAddresses } from '@stufftr/manifest/refValues';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { isListField, listValue } from '@stufftr/manifest/valueSchema';
import type { HostState } from './runtime';

/** The DOM event `<str-render>` dispatches for the action (bubbling, composed) */
export const COMPOSE_LINKED_EVENT = 'str-compose-linked';

/** `from: "page"`: the viewed page itself */
export const FROM_PAGE = 'page';

/** `copy`'s `from: "page.id"`: the event id of the version viewed */
export const FROM_PAGE_ID = 'page.id';

/** One entry of the action's `copy` */
interface CopiedValue {
  from: string;
  to: string;
}

/** One entry of the action's `links` */
export interface ComposeLink {
  from: string;
  to?: string;
  checked?: boolean;
}

/** A page the new post links: the viewed page or one it links */
export interface LinkedPage {
  /** Its address, else its event id */
  link: string;
  /** Where it came from: `page` or the viewed post's field */
  from: string;
  /** The new post's field it fills; without one, an `a` tag */
  to?: string;
  /** Ticked to start with */
  checked: boolean;
  /** What fills the field instead of the link: the page isn't published yet */
  value?: unknown;
}

/** What to compose: the post type and the pages it may link */
export interface ComposeLinkedRequest {
  /** The post type: its manifest's id or `30078:` address */
  manifest: string;
  /** The viewed page: its address, else its event id (`/host/event`) */
  link: string;
  pages: LinkedPage[];
  /** What the viewed post says (`copy`), by the new post's field */
  copied?: Record<string, string | number>;
}

const isLink = (value: unknown): value is ComposeLink =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as ComposeLink).from === 'string' &&
  (value as ComposeLink).from !== '' &&
  ((value as ComposeLink).to === undefined || typeof (value as ComposeLink).to === 'string') &&
  ((value as ComposeLink).checked === undefined ||
    typeof (value as ComposeLink).checked === 'boolean');

const isCopy = (value: unknown): value is CopiedValue =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as CopiedValue).from === 'string' &&
  typeof (value as CopiedValue).to === 'string' &&
  (value as CopiedValue).to !== '';

/** The values to copy that are there; none of a private post, as the new one may be public */
function copiedValues(
  copy: readonly CopiedValue[],
  event: HostState['event'],
  values: Record<string, unknown>
): Record<string, string | number> {
  if (event?.private) return {};
  return Object.fromEntries(
    copy.flatMap(({ from, to }) => {
      const value = from === FROM_PAGE_ID ? event?.id : values[from];
      const isSaid = typeof value === 'number' || (typeof value === 'string' && value !== '');
      return isSaid ? [[to, value] as const] : [];
    })
  );
}

/**
 * The request of a `composeLinked` action; a reason when it can't run. `values` are the viewed
 * post's (its scope's state), read for links `from` its fields
 */
export function composeLinkedRequest(
  params: Record<string, unknown> | undefined,
  host: HostState | undefined,
  values: Record<string, unknown> = {}
): ComposeLinkedRequest | string {
  const manifest = params?.manifest;
  const links = params?.links;
  if (typeof manifest !== 'string' || !manifest) return 'composeLinked needs `manifest`';
  if (!Array.isArray(links) || links.length === 0 || !links.every(isLink))
    return 'composeLinked needs `links`: [{ from, to?, checked? }]';
  const copy = params?.copy ?? [];
  if (!Array.isArray(copy) || !copy.every(isCopy))
    return 'composeLinked’s `copy` is [{ from, to }]';
  const link = host?.event?.address ?? host?.event?.id;
  if (!link) return 'composeLinked runs on a viewed post (`/host/event`)';
  const { value } = host?.event ?? {};
  const seen = new Set<string>();
  const pages = links.flatMap(({ from, to, checked = false }) =>
    (from === FROM_PAGE ? [link] : refAddresses(values[from])).flatMap((page) => {
      const unpublished = from === FROM_PAGE && value !== undefined;
      // A page that isn't published can't be linked, only fill a field
      if (seen.has(page) || (unpublished && !to)) return [];
      seen.add(page);
      return [
        { link: page, from, ...(to ? { to } : {}), checked, ...(unpublished ? { value } : {}) },
      ];
    })
  );
  const copied = copiedValues(copy, host?.event, values);
  return { manifest, link, pages, ...(Object.keys(copied).length > 0 ? { copied } : {}) };
}

/**
 * What the composer starts with: what was copied, and each ticked page in its field (a list for a
 * field taking several)
 */
export function composeLinkedPrefill(
  post: NostrPostManifest,
  pages: readonly LinkedPage[],
  ticked: ReadonlySet<string> = new Set(pages.filter((p) => p.checked).map((p) => p.link)),
  copied: Readonly<Record<string, string | number>> = {}
): Record<string, unknown> {
  const prefill: Record<string, unknown> = Object.fromEntries(
    Object.entries(copied).filter(([id]) => post.fields.some((f) => f.id === id))
  );
  for (const page of pages) {
    const field = post.fields.find((f) => f.id === page.to);
    if (!field || !ticked.has(page.link)) continue;
    const before = prefill[field.id];
    const value = page.value ?? page.link;
    prefill[field.id] = isListField(field) ? [...listValue(before), value] : (before ?? value);
  }
  return prefill;
}

/**
 * Whether a link can go into `extraTags`: an address, without the `,` that separates its tags.
 * A page's d tag and its values are its author's: a comma would add tags of theirs to the post
 * the reader signs (review on #705)
 */
const taggable = (link: string): boolean =>
  !link.includes(',') && parseAddress(link.trim()) !== undefined;

/** The composer's `extraTags`: an `a` tag for each ticked page without a field */
export const composeLinkedTags = (
  pages: readonly LinkedPage[],
  ticked: ReadonlySet<string>
): string =>
  pages
    .filter((page) => !page.to && ticked.has(page.link) && taggable(page.link))
    .map((page) => `a:${page.link}`)
    .join(',');
