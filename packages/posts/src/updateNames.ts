/** The names of the pages and people that update comments add (`fieldUpdates`), from relays */

import type { DisplayableEvent } from '@stufftr/core/nostr/event';
import { changesOf } from '@stufftr/manifest/updateTags';
import { fetchProfile } from '@stufftr/signer';
import { loadPageNames } from './pageNames';
import { authorDisplayName } from './profiles';

/** Names by a page's address or a person's pubkey, for the pages and people the comments' tags add */
export async function loadUpdateNames(
  comments: readonly DisplayableEvent[]
): Promise<Map<string, string>> {
  const added = comments.flatMap(({ tags }) => changesOf(tags).flatMap(({ add }) => add.tags));
  const values = (name: string) => [
    ...new Set(added.flatMap((tag) => (tag[0] === name && tag[1] ? [tag[1]] : []))),
  ];
  const [pages, people] = await Promise.all([
    loadPageNames(values('a')),
    Promise.all(
      values('p').map(async (pubkey): Promise<[string, string]> => {
        const profile = await fetchProfile(pubkey).catch(() => undefined);
        return [pubkey, authorDisplayName(profile, pubkey)];
      })
    ),
  ]);
  return new Map([...pages, ...people]);
}
