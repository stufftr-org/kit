/**
 * The viewed post as an entity page gives it to the lists drawn on it (`/host/event` of
 * `@stufftr/render`, #698): what posts linking it link. Also the newest version of each listed
 * post. Framework-free.
 */

import { newestBy, newestFirst, newestOf } from '@stufftr/core/helpers/compare';
import { isWebUrl } from '@stufftr/core/helpers/url';
import { WIKI_KIND } from '@stufftr/core/nostr/nip54';
import { pageLinks, subjectIds, tagsWithoutLineIds } from '@stufftr/core/nostr/nip73';
import { dTagOf } from '@stufftr/core/nostr/tags';
import type { SignedEvent } from '@stufftr/signer';
import { addressOf } from './threads';

/** What posts linking events (e.g. a wiki page's versions) link: addresses or ids, and `i` links */
export interface HostLinks {
  addresses: string[];
  ids: string[];
  links: string[];
}

/** What posts name an event's thing by: a wiki page's web links too, e.g. a band's own website */
const linksOf = ({ kind, content, tags }: SignedEvent): string[] => [
  ...subjectIds(tagsWithoutLineIds({ content, tags })),
  ...(kind === WIKI_KIND ? pageLinks(tags).filter(isWebUrl) : []),
];

/** The links of events: their addresses (every version), the ids of those without, and what they are about (`subjectIds`, a page's web links) */
export const hostLinks = (events: readonly SignedEvent[]): HostLinks => ({
  addresses: [...new Set(events.flatMap((e) => addressOf(e) ?? []))],
  ids: events.filter((e) => !addressOf(e)).map((e) => e.id),
  links: [...new Set(events.flatMap(linksOf))],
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
  const newest = newestOf(events);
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
export const newestItems = (events: readonly SignedEvent[]): SignedEvent[] =>
  newestBy(events, (event) =>
    event.kind === WIKI_KIND ? `wiki:${dTagOf(event)}` : addressOf(event)
  ).sort(newestFirst);
