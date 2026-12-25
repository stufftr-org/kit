/**
 * A link-only venue (a post or page stores only the link to the venue's wiki
 * page) read back as a place: load the venue page and take its name, area and
 * OSM identity from its tags, so views can show the name and map and editing
 * can fill the venue field.
 */

import { parseAddress } from '@stufftr/core/nostr/address';
import { dTagOf } from '@stufftr/core/nostr/tags';
import type { PostField } from '@stufftr/plugins/types';
import {
  DEFAULT_WIKI_RELAYS,
  defaultResolver,
  fetchEntityVersions,
  type WikiEvent,
} from '@stufftr/wiki';
import { type VenueData, venueFromTags } from './core';

/** A venue value that names its page but not its place yet */
export const needsPage = (value: unknown): value is VenueData =>
  !!value &&
  typeof value === 'object' &&
  !Array.isArray(value) &&
  !!(value as VenueData).wikiEntity &&
  !(value as VenueData).geohash;

/** A venue given as its page's address (`30818:<pubkey>:<d-tag>`, e.g. "Add" on the page) */
export function venueFromAddress(value: unknown): unknown {
  const page = typeof value === 'string' ? parseAddress(value) : undefined;
  return page?.kind === 30818 ? { wikiEntity: { pubkey: page.pubkey, dTag: page.d } } : value;
}

/** The place a venue page describes, from its tags (title as the name) */
export function venueFromPage(page: WikiEvent, field: PostField): VenueData | undefined {
  const fromTags = venueFromTags(page.tags, field);
  if (!fromTags) return undefined;
  const title = page.tags.find((t) => t[0] === 'title')?.[1];
  const dTag = dTagOf(page) ?? '';
  return { ...fromTags, name: title ?? fromTags.name, wikiEntity: { pubkey: page.pubkey, dTag } };
}

/**
 * The venue with its place loaded from its page: the version by the linked
 * author if there is one, else the resolved version. The value as is when the
 * page can't be found.
 */
export async function loadVenueFromPage(
  venue: VenueData,
  field: PostField,
  relays: string[] = DEFAULT_WIKI_RELAYS
): Promise<VenueData> {
  const link = venue.wikiEntity;
  if (!link) return venue;
  const versions = await fetchEntityVersions(link.dTag, relays).catch(() => []);
  const page = versions.find((v) => v.pubkey === link.pubkey) ?? defaultResolver(versions);
  const place = page ? venueFromPage(page, field) : undefined;
  return place ? { ...venue, ...place, wikiEntity: link } : venue;
}
