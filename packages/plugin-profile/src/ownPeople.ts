/**
 * Adding somebody to a public list of the user's, or taking them off it: their follow list (kind
 * 3), or a list of people (kind 30000). Only on one that was found: a new one in its place would
 * take everybody else off it.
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
import { followsOf, setFollows } from './people';

/** The user's follow list, or their list of people with this name (`d`) */
export type OwnPeopleList = { kind: 3 } | { kind: 30000; d: string };

async function change(person: string, list: OwnPeopleList, isOn: boolean): Promise<Result<void>> {
  const self = await getPublicKey();
  const filter: FetchFilter = {
    kinds: [list.kind],
    authors: [self],
    ...('d' in list ? { '#d': [list.d] } : {}),
  };
  const relays = await fetchUserRelays(self, DEFAULT_RELAYS);
  const newest = newestOf(await fetchEvents(filter, relays, { waitForAll: true, complete: true }));
  if (!newest) return fail("The list wasn't found on your relays, so nothing was changed");
  const { tags } = newest;
  const changed = isOn
    ? [...tags, ['p', person]]
    : tags.filter(([name, value]) => name !== 'p' || value !== person);
  const settled = (now: readonly string[][]): Result<void> => {
    if (list.kind === 3) setFollows(self, followsOf({ tags: now }));
    return ok(undefined);
  };
  if (followsOf(newest).includes(person) === isOn) return settled(tags);
  const { publishResults } = await signAndPublish({
    kind: newest.kind,
    pubkey: self,
    // A replacement has to be newer, also within the same second
    created_at: Math.max(Math.floor(Date.now() / 1000), newest.created_at + 1),
    // What else is in it stays, also private entries (its content)
    content: newest.content,
    tags: changed as NostrTag[],
  });
  if (publishResults.success === 0) return fail('No relay accepted the list');
  return settled(changed);
}

export const addPersonToList = (person: string, list: OwnPeopleList): Promise<Result<void>> =>
  change(person, list, true).catch((error: unknown) => fail(error));

/** Takes somebody off a list; an entry only its owner can read stays */
export const removePersonFromList = (person: string, list: OwnPeopleList): Promise<Result<void>> =>
  change(person, list, false).catch((error: unknown) => fail(error));
