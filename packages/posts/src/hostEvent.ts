/**
 * The viewed post as an entity page gives it to the lists drawn on it (`/host/event` of
 * `@stufftr/render`, #698): what posts linking it link. Also the newest version of each listed
 * post. Framework-free.
 */

import { WIKI_KIND } from '@stufftr/core/nostr/nip54';
import { dTagOf } from '@stufftr/core/nostr/tags';
import type { SignedEvent } from '@stufftr/signer';
import { addressOf } from './threads';

/** What posts linking events (e.g. a wiki page's versions) link: addresses or ids, and `i` links */
export interface HostLinks {
  addresses: string[];
  ids: string[];
  links: string[];
}

/** NIP-73's country identifier (`iso3166:TH`) */
const COUNTRY = /^iso3166:/i;

/**
 * An event's `i` links. A country (`iso3166:`) only where it is what the event is about: an event at a
 * place or in a city (it has a `g` geohash) also names its country, and posts don't link it by that
 * (#691: a gig in Bangkok and a review in Pattaya aren't linked)
 */
const iLinks = (event: SignedEvent): string[] => {
  const atPlace = event.tags.some((t) => t[0] === 'g' && t[1]);
  return event.tags
    .filter((t) => t[0] === 'i' && t[1] && !(atPlace && COUNTRY.test(t[1])))
    .map((t) => t[1] as string);
};

/** The links of events: their addresses (every version), the ids of those without, `i` links */
export const hostLinks = (events: readonly SignedEvent[]): HostLinks => ({
  addresses: [...new Set(events.flatMap((e) => addressOf(e) ?? []))],
  ids: events.filter((e) => !addressOf(e)).map((e) => e.id),
  links: [...new Set(events.flatMap(iLinks))],
});

/**
 * The viewed post as a page's host gives it (`/host/event`): its address and id (the newest
 * version's), and `links`, what posts linking it link (`hostLinks`)
 */
export function hostEventOf(events: readonly SignedEvent[]): {
  address?: string;
  id?: string;
  links: string[];
} {
  const newest = [...events].sort((a, b) => b.created_at - a.created_at)[0];
  const target = hostLinks(events);
  const address = newest ? addressOf(newest) : undefined;
  return {
    ...(address ? { address } : {}),
    ...(newest ? { id: newest.id } : {}),
    links: [...target.addresses, ...target.ids, ...target.links],
  };
}

/**
 * The newest version of each item: per address, and per d-tag for wiki pages (every author's
 * version of a page is the same entity); newest first
 */
export const newestItems = (events: readonly SignedEvent[]): SignedEvent[] => {
  const byKey = new Map<string, SignedEvent>();
  for (const event of events) {
    const key = event.kind === WIKI_KIND ? `wiki:${dTagOf(event)}` : (addressOf(event) ?? event.id);
    const known = byKey.get(key);
    if (!known || event.created_at > known.created_at) byKey.set(key, event);
  }
  return [...byKey.values()].sort((a, b) => b.created_at - a.created_at);
};
