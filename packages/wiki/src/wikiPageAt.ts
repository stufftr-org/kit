/**
 * @stufftr/wiki - A wiki page by address, as the parts of its page read it (#698): every author's
 * version of its d-tag and the one the resolver shows. The page's `StrPost` (through the wiki's
 * kind reader) and the wiki components in its spec (header, links, versions) ask for the same
 * address, so it is fetched once per address and relays while the page is open.
 */

import { fetchEntityVersions } from './fetch';
import { DEFAULT_WIKI_RELAYS } from './nip54';
import { defaultResolver, type WikiEvent } from './resolver';

export interface WikiPage {
  /** Every author's version, newest first */
  events: WikiEvent[];
  /** The version shown: the resolver's pick */
  shown?: WikiEvent;
}

const pages = new Map<string, Promise<WikiPage>>();

/** The d-tag an address (`30818:<pubkey>:<d-tag>`) names: the entity, by any author */
export const wikiDTagOf = (address: string): string => address.split(':').slice(2).join(':');

/** The page at an address: every version of its d-tag and the resolver's pick (cached) */
export const wikiPageAt = (address: string, relays?: string[]): Promise<WikiPage> =>
  wikiPageOf(wikiDTagOf(address), relays);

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
