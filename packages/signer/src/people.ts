/**
 * @stufftr/signer - A people source (#326): whose events a component shows, given as pubkeys or as
 * lists of people on Nostr that others maintain
 *
 * An entry is a pubkey (hex, `npub1…`, `nprofile1…`) or a NIP-51 list's address
 * (`30000:<pubkey>:<d-tag>`, `naddr1…`, also a follow list `3:<pubkey>:`). A list gives the people in its
 * `p` tags, and those of the lists its `a` tags name, so each moderator can keep their own:
 * several entries, or a list of lists, are the union. Only the lists' public items are read.
 */

import { isHex, isPubkey } from '@stufftr/core/helpers/hex';
import { formatAddress, parseAddress } from '@stufftr/core/nostr/address';
import { decodeProfile } from '@stufftr/core/nostr/nip19';
import { publicRelayUrls } from '@stufftr/core/nostr/relays';
import { DEFAULT_RELAYS, fetchEvents } from './fetch';
import type { SignedEvent } from './index';
import { fetchUserRelays } from './relays';

/** Pubkeys or addresses of lists of people, one or several */
export type PeopleSource = string | readonly string[];

/** Lists in lists are followed this deep, and this many lists are read at most */
const MAX_DEPTH = 3;
const MAX_LISTS = 50;
/** Relays refuse filters with many more authors */
export const MAX_PEOPLE = 1000;

/** Kinds whose `p` tags are people: follows, follow sets and other people sets, starter packs */
const LIST_KINDS: ReadonlySet<number> = new Set([3, 30000, 39089, 39092]);

const entriesOf = (source: PeopleSource | undefined): string[] =>
  (typeof source === 'string' ? [source] : [...(source ?? [])])
    .map((entry) => entry.trim().replace(/^nostr:/, ''))
    .filter(Boolean);

/** Whether a source names lists (or npubs), so it must be resolved; plain pubkeys needn't be */
export const needsResolving = (source: PeopleSource | undefined): boolean =>
  typeof source === 'string' || entriesOf(source).some((entry) => !isPubkey(entry));

/**
 * A person's hex pubkey from a hex key (any case), an `npub` or `nprofile`, also as a `nostr:`
 * link or after an `@`; undefined for anything else (a list, a name)
 */
export const toPubkey = (person: string): string | undefined => {
  const value = person.trim().replace(/^(nostr:|@)/, '');
  if (isHex(value, 32)) return value.toLowerCase();
  return /^(npub|nprofile)1/.test(value) ? decodeProfile(value)?.pubkey : undefined;
};

/** The entry's list address, if it is a list of people's */
const listOf = (entry: string): string | undefined => {
  const parts = parseAddress(entry);
  return parts && LIST_KINDS.has(parts.kind) ? formatAddress(parts) : undefined;
};

const tagValues = (event: SignedEvent, name: string): string[] =>
  event.tags.flatMap((tag) => (tag[0] === name && tag[1] ? [tag[1]] : []));

export interface PeopleOptions {
  /** Where the lists are read from; default their authors' relays plus the default ones */
  relays?: string[];
  /** The people again, when a newer version of a list arrives after the answer */
  onChange?: (pubkeys: string[]) => void;
}

type Versions = Map<string, SignedEvent>;

/** Reads one list: its newest version so far; ones that come after the answer through `onNewer` */
async function readList(
  address: string,
  relays: string[] | undefined,
  onNewer: () => void,
  versions: Versions
): Promise<SignedEvent | undefined> {
  const { kind, pubkey, d } = parseAddress(address) ?? { kind: 0, pubkey: '', d: '' };
  // The author's relays are theirs to name: only public ones, so a list can't make the reader's
  // browser reach their own device or network (review on #705)
  const theirs = relays ? [] : publicRelayUrls(await fetchUserRelays(pubkey).catch(() => []));
  const from = relays ?? (theirs.length > 0 ? theirs : DEFAULT_RELAYS);
  const keep = (events: readonly SignedEvent[]): boolean => {
    const newest = events.reduce<SignedEvent | undefined>(
      (best, event) => (!best || event.created_at > best.created_at ? event : best),
      versions.get(address)
    );
    if (!newest || newest === versions.get(address)) return false;
    versions.set(address, newest);
    return true;
  };
  const filter = {
    kinds: [kind],
    authors: [pubkey],
    ...(kind === 3 ? {} : { '#d': [d] }),
  };
  // What the relays send before the answer is part of it, not newer than it (#705)
  let answered = false;
  const found = await fetchEvents(filter, from, {
    onUpdate: (events) => {
      if (keep(events) && answered) onNewer();
    },
  }).catch(() => []);
  answered = true;
  keep(found);
  return versions.get(address);
}

/** The people of entries and of the lists they name, as deep as `depth` */
async function collect(
  entries: readonly string[],
  read: (address: string) => Promise<SignedEvent | undefined>,
  seen: Set<string>,
  depth: number
): Promise<string[]> {
  const people = entries.flatMap((entry) => toPubkey(entry) ?? []);
  if (depth === 0) return people;
  const lists = [...new Set(entries.flatMap((entry) => listOf(entry) ?? []))]
    .filter((address) => !seen.has(address))
    .slice(0, MAX_LISTS - seen.size);
  for (const address of lists) seen.add(address);
  const nested = await Promise.all(
    lists.map(async (address) => {
      const list = await read(address);
      if (!list) return [];
      const items = [...tagValues(list, 'p').filter((p) => isPubkey(p)), ...tagValues(list, 'a')];
      return collect(items, read, seen, depth - 1);
    })
  );
  return [...people, ...nested.flat()];
}

/**
 * The pubkeys of a people source, each once (at most `MAX_PEOPLE`). A list that isn't found gives
 * no one: an empty answer means nobody's events, not everybody's.
 */
export async function resolvePeople(
  source: PeopleSource | undefined,
  { relays, onChange }: PeopleOptions = {}
): Promise<string[]> {
  const versions: Versions = new Map();
  let answer: string | undefined;
  let running = false;
  let newer = false;

  const run = async (read: (address: string) => Promise<SignedEvent | undefined>) => {
    const people = await collect(entriesOf(source), read, new Set(), MAX_DEPTH);
    return [...new Set(people)].slice(0, MAX_PEOPLE);
  };
  const key = (people: string[]) => [...people].sort().join();

  // A newer list: the lists known are read from memory, ones it adds from the relays
  const refresh = () => {
    newer = true;
    if (!onChange || answer === undefined || running) return;
    running = true;
    newer = false;
    void run(readKnown).then((people) => {
      running = false;
      if (key(people) !== answer) {
        answer = key(people);
        onChange(people);
      }
      if (newer) refresh();
    });
  };
  const fromRelays = (address: string) => readList(address, relays, refresh, versions);
  const readKnown = async (address: string) => versions.get(address) ?? fromRelays(address);

  let people = await run(fromRelays);
  // Without `onChange`, a newer version that came while loading is followed before returning
  // (review 6472229869): what it adds is read too, a few passes at most
  for (let pass = 0; newer && !onChange && pass < MAX_DEPTH; pass++) {
    newer = false;
    people = await run(readKnown);
  }
  answer = key(people);
  // With `onChange`, it is followed afterwards and told
  if (newer) refresh();
  return people;
}

/**
 * A people source from an HTML attribute: a JSON array, or entries separated by commas or spaces,
 * e.g. `authors="30000:<pubkey>:<d-tag>"`
 */
export function parsePeople(text: string | null): string[] | undefined {
  const trimmed = text?.trim();
  if (!trimmed) return undefined;
  if (!trimmed.startsWith('[')) return trimmed.split(/[\s,]+/).filter(Boolean);
  try {
    const parsed: unknown = JSON.parse(trimmed);
    return Array.isArray(parsed) ? parsed.filter((p): p is string => typeof p === 'string') : [];
  } catch {
    return [];
  }
}
