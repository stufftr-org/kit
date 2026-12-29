/**
 * Adding somebody to a public list of the user's: their follow list (kind 3), or a list of people
 * (kind 30000). Only to one that was found: a new one in its place would take everybody else off it.
 */

import { newestOf } from '@stufftr/core/helpers/compare';
import { fail, ok, type Result } from '@stufftr/core/helpers/result';
import type { NostrTag } from '@stufftr/core/nostr/event';
import {
  DEFAULT_RELAYS,
  type FetchFilter,
  fetchEvents,
  fetchUserRelays,
  getPublicKey,
  signAndPublish,
} from '@stufftr/signer';
import { followsOf, forgetFollows } from './people';

/** The user's follow list, or their list of people with this name (`d`) */
export type OwnPeopleList = { kind: 3 } | { kind: 30000; d: string };

async function add(person: string, list: OwnPeopleList): Promise<Result<void>> {
  const self = await getPublicKey();
  const filter: FetchFilter = {
    kinds: [list.kind],
    authors: [self],
    ...('d' in list ? { '#d': [list.d] } : {}),
  };
  const relays = await fetchUserRelays(self, DEFAULT_RELAYS);
  const newest = newestOf(await fetchEvents(filter, relays, { waitForAll: true, complete: true }));
  if (!newest) return fail("The list wasn't found on your relays, so nothing was changed");
  if (followsOf(newest).includes(person)) return ok(undefined);
  const { publishResults } = await signAndPublish({
    kind: newest.kind,
    pubkey: self,
    // A replacement has to be newer, also within the same second
    created_at: Math.max(Math.floor(Date.now() / 1000), newest.created_at + 1),
    // What else is in it stays, also private entries (its content)
    content: newest.content,
    tags: [...newest.tags, ['p', person]] as NostrTag[],
  });
  if (publishResults.success === 0) return fail('No relay accepted the list');
  if (list.kind === 3) forgetFollows(self);
  return ok(undefined);
}

export const addPersonToList = (person: string, list: OwnPeopleList): Promise<Result<void>> =>
  add(person, list).catch((error: unknown) => fail(error));
