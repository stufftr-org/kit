/**
 * @stufftr/manifest/refValues - Referenced entities as the pickers store them: pages by address,
 * and entities without a page by name and links
 */

import { isWebUrl } from '@stufftr/core/helpers/url';
import { parseAddress } from '@stufftr/core/nostr/address';

type RefLike = {
  dTag?: unknown;
  resolvedPubkey?: unknown;
  /** A venue's wiki page, set when the venue hub created or found it */
  wikiEntity?: { pubkey?: unknown; dTag?: unknown };
  /** An entity without a page: its name and its links (NIP-73 `i` values, web links among them) */
  displayName?: unknown;
  externalIds?: unknown;
};

/**
 * A reference value: an address, or entities (objects, e.g. `{ dTag, resolvedPubkey }`), also
 * ones without a page (yet). The field's plugin checks the entities themselves
 */
export const isRefValue = (value: unknown): boolean => {
  if (typeof value === 'string') return value.trim() !== '';
  const items = Array.isArray(value) ? value : [value];
  return (
    items.length > 0 &&
    items.every((v) => (typeof v === 'string' ? v.trim() !== '' : typeof v === 'object' && v))
  );
};

/** The address of one referenced entity, if the value names one */
export const refAddress = (v: unknown): string | undefined => {
  if (typeof v === 'string') return v.startsWith('30818:') ? v : undefined;
  const ref = v as RefLike | null;
  // An entity without a page has an empty d-tag and pubkey: its page, if publishing created one,
  // is its `wikiEntity`
  if (
    ref &&
    typeof ref.dTag === 'string' &&
    ref.dTag &&
    typeof ref.resolvedPubkey === 'string' &&
    ref.resolvedPubkey
  ) {
    return `30818:${ref.resolvedPubkey}:${ref.dTag}`;
  }
  const page = ref?.wikiEntity;
  if (page && typeof page.dTag === 'string' && typeof page.pubkey === 'string') {
    return `30818:${page.pubkey}:${page.dTag}`;
  }
  return undefined;
};

/**
 * The addresses in a reference value: an entity (`{ dTag, resolvedPubkey }`),
 * a venue with its wiki page (`{ wikiEntity: { pubkey, dTag } }`), an address, or a list
 */
export function refAddresses(value: unknown): string[] {
  return (Array.isArray(value) ? value : [value]).flatMap((v) => refAddress(v) ?? []);
}

/** An entity without a page, by name, with its web links */
export type NamedRef = { name: string; links: string[] };

export const isWebLink = (id: unknown): id is string =>
  // A role line lists links in brackets, so one with these can't be written there
  isWebUrl(id) && !/[\s(),]/.test(id);

/** The name and web links of an entity without a page; undefined for a page or a nameless value */
export const namedRef = (v: unknown): NamedRef | undefined => {
  if (refAddress(v) || typeof v !== 'object' || !v) return undefined;
  const { displayName, externalIds } = v as RefLike;
  const name = typeof displayName === 'string' ? displayName.replace(/\s+/g, ' ').trim() : '';
  const links = Array.isArray(externalIds) ? externalIds.filter(isWebLink) : [];
  return name ? { name, links } : undefined;
};

const PAGE_KEYS = new Set(['dTag', 'resolvedPubkey', 'externalIds', 'wikiEntity', 'displayName']);

/** Whether a value says nothing but a page: `entityFromAddress`, or a venue with only its page */
export const isPageOnly = (v: unknown): boolean =>
  !!refAddress(v) &&
  (typeof v === 'string' || Object.keys(Object(v)).every((k) => PAGE_KEYS.has(k)));

/** A picked entity rebuilt from its address, as the wiki-entity picker stores it */
export const entityFromAddress = (address: string) => {
  const { pubkey = '', d: dTag = '' } = parseAddress(address) ?? {};
  // Both shapes: a picked entity, and a venue's wiki page
  return {
    dTag,
    resolvedPubkey: pubkey,
    externalIds: [] as string[],
    wikiEntity: { pubkey, dTag },
  };
};

/** An entity without a page, as the wiki-entity picker stores it */
export const entityFromName = ({ name, links }: NamedRef) => ({
  dTag: '',
  resolvedPubkey: '',
  externalIds: links,
  displayName: name,
  unlinked: true as const,
});
