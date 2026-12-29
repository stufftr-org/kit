/**
 * @stufftr/wiki - A wiki page by address, as the parts of its page read it (#698): every author's
 * version of its d-tag and the one the resolver shows. The page's `StrPost` (through the wiki's
 * kind reader) and the wiki components in its spec (header, links, versions) ask for the same
 * address, so it is fetched once per address and relays while the page is open.
 */

import { formatAddress, parseAddress } from '@stufftr/core/nostr/address';
import { dTagOf } from '@stufftr/core/nostr/tags';
import { fetchEntityVersions } from './fetch';
import { DEFAULT_WIKI_RELAYS } from './nip54';
import { defaultResolver, type WikiEvent } from './resolver';

export interface WikiPage {
  /** Every author's version, newest first; none for a draft */
  events: WikiEvent[];
  /** The version shown: the resolver's pick */
  shown?: WikiEvent;
}

/** Pages not published yet, by address: drawn like the others while someone shows them */
const drafts = new Map<string, WikiEvent>();

/**
 * A page that isn't published, for the elements drawing it: `wikiPageAt` its address (by its
 * author, e.g. `NOBODY_PUBKEY`) gives it, with no versions. Returns the function that ends it
 */
export function registerWikiDraft(event: WikiEvent): () => void {
  const address = formatAddress({ ...event, d: dTagOf(event) ?? '' });
  drafts.set(address, event);
  return () => {
    if (drafts.get(address) === event) drafts.delete(address);
  };
}

const pages = new Map<string, Promise<WikiPage>>();

/** The d-tag an address (`30818:<pubkey>:<d-tag>`) names: the entity, by any author */
export const wikiDTagOf = (address: string): string => parseAddress(address)?.d ?? '';

/** The page at an address: every version of its d-tag and the resolver's pick (cached) */
export const wikiPageAt = (address: string, relays?: string[]): Promise<WikiPage> => {
  const draft = drafts.get(address);
  return draft
    ? Promise.resolve({ events: [], shown: draft })
    : wikiPageOf(wikiDTagOf(address), relays);
};

/** The page of an entity by its d-tag, e.g. from an app's route: as `wikiPageAt` (cached) */
export function wikiPageOf(
  dTag: string,
  relays: string[] = DEFAULT_WIKI_RELAYS
): Promise<WikiPage> {
  const key = `${dTag}|${relays.join(',')}`;
  const known = pages.get(key);
  if (known) return known;
  const loading = fetchEntityVersions(dTag, relays).then(
    (events) => ({ events, shown: defaultResolver(events) ?? undefined }),
    (error: unknown) => {
      pages.delete(key);
      throw error;
    }
  );
  pages.set(key, loading);
  return loading;
}

/** Forgets the loaded pages, e.g. after publishing a version */
export const forgetWikiPages = (): void => pages.clear();
