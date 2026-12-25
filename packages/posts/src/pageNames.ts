/**
 * @stufftr/posts - The names of the pages a new post can link (#698: the pages `composeLinked`
 * offers, e.g. a photo added to a gig can also show on its venue's page and an artist's page).
 */

import { parseAddress } from '@stufftr/core/nostr/address';
import { DEFAULT_RELAYS, fetchEvents, type SignedEvent } from '@stufftr/signer';
import { newestItems } from './hostEvent';
import { targetFilters } from './references';
import { addressOf } from './threads';

/** A page's name from its title, without the type in brackets: "Faustus (musician)" → "Faustus" */
const pageName = (event: SignedEvent | undefined, address: string): string => {
  const title = event?.tags.find((t) => t[0] === 'title')?.[1] ?? '';
  return (
    title.replace(/\s*\([^)]*\)\s*$/, '').trim() ||
    // Until the page arrives: its d-tag as words ("1981-soul-&-sold-musician" → "1981 soul & sold musician")
    (parseAddress(address)?.d ?? '').replace(/-/g, ' ')
  );
};

/** The newest version of each page (by address or id); none when the relays fail */
const newestPages = (targets: string[], relays: string[]): Promise<SignedEvent[]> =>
  targets.length === 0
    ? Promise.resolve([])
    : fetchEvents(targetFilters(targets), relays)
        .then(newestItems)
        .catch(() => [] as SignedEvent[]);

/**
 * The names of pages by their address (or event id), from their titles without the type in
 * brackets (#698: the pages `composeLinked` offers). Until the pages arrive, a name from the
 * address's d-tag; `onNames` gets those at once
 */
export async function loadPageNames(
  links: string[],
  {
    relays = DEFAULT_RELAYS,
    onNames,
  }: { relays?: string[]; onNames?: (names: Map<string, string>) => void } = {}
): Promise<Map<string, string>> {
  const named = (pages: Map<string, SignedEvent>) =>
    new Map(links.map((link) => [link, pageName(pages.get(link), link)]));
  onNames?.(named(new Map()));
  const pages = await newestPages(links, relays);
  return named(new Map(pages.map((p) => [addressOf(p) ?? p.id, p])));
}
