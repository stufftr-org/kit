/** The names of the pages and people that update comments link (`fieldUpdates`), from relays */

import type { DisplayableEvent } from '@stufftr/core/nostr/event';
import { decodeNaddr, decodeProfile } from '@stufftr/core/nostr/nip19';
import { fetchProfile } from '@stufftr/signer';
import { loadPageNames } from './pageNames';
import { authorDisplayName } from './profiles';

const LINK = /nostr:(n(?:addr|pub|profile)1[02-9ac-hj-np-z]+)/g;

/** Names by a page's address or a person's pubkey, for those the comments link */
export async function loadUpdateNames(
  comments: readonly DisplayableEvent[]
): Promise<Map<string, string>> {
  const links = new Set(
    comments.flatMap(({ content }) => [...content.matchAll(LINK)].map(([, entity = '']) => entity))
  );
  const linked = [...links];
  const pubkeys = new Set(linked.flatMap((link) => decodeProfile(link)?.pubkey ?? []));
  const [pages, people] = await Promise.all([
    loadPageNames(linked.flatMap((link) => decodeNaddr(link) ?? [])),
    Promise.all(
      [...pubkeys].map(async (pubkey): Promise<[string, string]> => {
        const profile = await fetchProfile(pubkey).catch(() => undefined);
        return [pubkey, authorDisplayName(profile, pubkey)];
      })
    ),
  ]);
  return new Map([...pages, ...people]);
}
