/**
 * The user's mute list on Nostr (NIP-51, kind 10000), so other apps hide the same people. Who is on
 * it stays private: new ones go into its encrypted part. It is replaced as a whole, so it is only
 * written after the newest one was read, and everything else on it stays.
 */

import { newestOf } from '@stufftr/core/helpers/compare';
import { isPubkey } from '@stufftr/core/helpers/hex';
import { asError, fail, ok, type Result } from '@stufftr/core/helpers/result';
import { queryRelays } from '@stufftr/local';
import {
  fetchUserRelays,
  getPublishRelays,
  publishToRelays,
  type SignedEvent,
} from '@stufftr/signer';
import { now } from './rumor';
import type { ChatSigner } from './types';

const MUTE_LIST_KIND = 10000;

export interface MutedPeople {
  /** Hex pubkeys */
  people: readonly string[];
  /** When the list was written (s); 0: there is none */
  at: number;
  /** Its private part was read too, or it has none */
  isWhole: boolean;
}

export interface MuteList {
  /** Undefined when the relays can't say */
  read: () => Promise<MutedPeople | undefined>;
  /** `since`: when the list known here was written; an older one isn't built on */
  change: (person: string, isMuted: boolean, since: number) => Promise<Result<MutedPeople>>;
}

type Tags = string[][];

const peopleIn = (...lists: Tags[]): string[] => [
  ...new Set(lists.flat().flatMap(([name, id]) => (name === 'p' && isPubkey(id) ? [id] : []))),
];

/** A list: its public tags, and its private ones where they can be read */
interface Parts {
  at: number;
  open: Tags;
  hidden: Tags | undefined;
}

const asPeople = ({ at, open, hidden }: Parts): MutedPeople => ({
  people: peopleIn(open, hidden ?? []),
  at,
  isWhole: !!hidden,
});

const parseTags = (json: string): Tags | undefined => {
  try {
    const tags: unknown = JSON.parse(json);
    return Array.isArray(tags) && tags.every((t) => Array.isArray(t)) ? (tags as Tags) : undefined;
  } catch {
    return undefined;
  }
};

/** The list's private tags; undefined when they can't be read (refused, or an old encryption) */
const privateTags = async (
  { nip44 }: ChatSigner,
  self: string,
  { content }: SignedEvent
): Promise<Tags | undefined> =>
  content ? parseTags(await nip44.decrypt(self, content).catch(() => '')) : [];

export function muteList(signer: ChatSigner): MuteList {
  /** The newest list in its two parts; undefined when the relays can't say */
  const newest = async (self: string): Promise<Parts | undefined> => {
    const filters = [{ kinds: [MUTE_LIST_KIND], authors: [self] }];
    const found = await queryRelays(filters, await fetchUserRelays(self), { all: true });
    const list = found && newestOf(found);
    if (!list) return found ? { at: 0, open: [], hidden: [] } : undefined;
    return { at: list.created_at, open: list.tags, hidden: await privateTags(signer, self, list) };
  };

  const publish = async (self: string, { at, open, hidden = [] }: Parts): Promise<boolean> => {
    const event = await signer.signEvent({
      kind: MUTE_LIST_KIND,
      created_at: at,
      tags: open,
      content: hidden.length > 0 ? await signer.nip44.encrypt(self, JSON.stringify(hidden)) : '',
    });
    return (await publishToRelays(event, await getPublishRelays(self))).success > 0;
  };

  const change = async (
    person: string,
    isMuted: boolean,
    since: number
  ): Promise<Result<MutedPeople>> => {
    const self = await signer.getPublicKey();
    const found = await newest(self);
    if (!found || found.at < since)
      return fail("Your mute list couldn't be read from your relays, so nothing was changed");
    const { at, open, hidden } = found;
    if (!hidden)
      return fail("The private part of your mute list can't be read, so nothing was changed");
    if (peopleIn(open, hidden).includes(person) === isMuted) return ok(asPeople(found));
    const others = (tags: Tags) => tags.filter(([name, id]) => name !== 'p' || id !== person);
    const next: Parts = {
      // A replacement has to be newer, also within the same second
      at: Math.max(now(), at + 1),
      open: others(open),
      hidden: [...others(hidden), ...(isMuted ? [['p', person]] : [])],
    };
    if (!(await publish(self, next))) return fail('No relay accepted your mute list');
    return ok(asPeople(next));
  };

  return {
    read: async () => {
      const found = await newest(await signer.getPublicKey());
      return found && asPeople(found);
    },
    change: (person, isMuted, since) =>
      change(person, isMuted, since).catch((error: unknown) => fail(asError(error))),
  };
}
