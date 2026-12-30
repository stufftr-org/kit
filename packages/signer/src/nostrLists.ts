/**
 * @stufftr/signer - The values of Nostr lists (NIP-51 lists and sets, follow lists, NIP-52
 * calendars), read as one kind of tag each: the people (`p`), addresses (`a`), events (`e`),
 * topics (`t`), outside ids (`i`) or links (`r`) on them (#1031)
 *
 * An `a` item that is a list itself is opened, not a value: a list of lists is the union of
 * theirs, so each moderator can keep their own. Private items are read from the reader's own lists
 * only (`privateTags`).
 */

import { newestOf } from '@stufftr/core/helpers/compare';
import { isEventId, isPubkey } from '@stufftr/core/helpers/hex';
import { formatAddress, isReplaceableKind, parseAddress } from '@stufftr/core/nostr/address';
import { publicRelayUrls } from '@stufftr/core/nostr/relays';
import { DEFAULT_RELAYS, fetchEvents } from './fetch';
import type { FetchFilter, SignedEvent } from './index';
import { privateTags, whenPrivateTags } from './privateTags';
import { fetchUserRelays } from './relays';

/** What is taken from a list: the tag its values are in */
export type ListTag = 'p' | 'a' | 'e' | 't' | 'i' | 'r';

/** Lists in lists are followed this deep, and this many lists are read at most */
const MAX_DEPTH = 3;
const MAX_LISTS = 50;
/** Values taken from lists at most: relays refuse filters with many more */
export const MAX_LIST_VALUES = 1000;

/**
 * Follows, bookmarks, interests; follow, bookmark, curation (articles, videos, pictures) and
 * interest sets; calendars; starter packs
 */
const LIST_KINDS: ReadonlySet<number> = new Set([
  3, 10003, 10015, 30000, 30003, 30004, 30005, 30006, 30015, 31924, 39089, 39092,
]);

/** The plain address of a list (`<kind>:<pubkey>:<d-tag>` or `naddr1…`); undefined for others */
export const listAddressOf = (entry: string): string | undefined => {
  const parts = parseAddress(entry.trim().replace(/^nostr:/, ''));
  return parts && LIST_KINDS.has(parts.kind) ? formatAddress(parts) : undefined;
};

const VALID: Partial<Record<ListTag, (value: string) => boolean>> = {
  p: isPubkey,
  e: isEventId,
  a: (value) => !!parseAddress(value) && !listAddressOf(value),
};

const tagValues = (tags: SignedEvent['tags'], name: string): string[] =>
  tags.flatMap((tag) => (tag[0] === name && tag[1] ? [tag[1]] : []));

export interface ListOptions {
  /** Where the lists are read from; default their authors' relays, else the default ones */
  relays?: string[];
  /**
   * The values again, when a newer version of a list arrives after the answer, or the reader's
   * signer has opened the private part of a list of theirs. Without it, the answer waits for that
   */
  onChange?: (values: string[]) => void;
}

/** A list's newest version, and when its author deleted it (NIP-09) */
interface Version {
  list?: SignedEvent;
  deletedAt: number;
}

type Versions = Map<string, Version>;

/** The list as it stands: none when it was deleted after this version */
const standing = (version: Version | undefined): SignedEvent | undefined =>
  version?.list && version.list.created_at > version.deletedAt ? version.list : undefined;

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
    const known = versions.get(address);
    const lists = events.filter((event) => event.kind === kind);
    const list = newestOf(known?.list ? [known.list, ...lists] : lists);
    const deleted = events.filter((event) => event.kind === 5).map((event) => event.created_at);
    const version = {
      ...(list ? { list } : {}),
      deletedAt: Math.max(known?.deletedAt ?? 0, ...deleted),
    };
    versions.set(address, version);
    return standing(version) !== standing(known);
  };
  const filter: FetchFilter = {
    kinds: [kind],
    authors: [pubkey],
    ...(isReplaceableKind(kind) ? {} : { '#d': [d] }),
  };
  // What the relays send before the answer is part of it, not newer than it (#705)
  let answered = false;
  const deletions = { kinds: [5], authors: [pubkey], '#a': [address] };
  const found = await fetchEvents([filter, deletions], from, {
    onUpdate: (events) => {
      if (keep(events) && answered) onNewer();
    },
  }).catch(() => []);
  answered = true;
  keep(found);
  return standing(versions.get(address));
}

type Read = (address: string) => Promise<SignedEvent['tags'] | undefined>;

/** The values on the lists, and on those they name, as deep as `depth` */
async function collect(
  addresses: readonly string[],
  take: readonly ListTag[],
  read: Read,
  seen: Set<string>,
  depth: number
): Promise<string[]> {
  if (depth === 0) return [];
  const lists = [...new Set(addresses.flatMap((address) => listAddressOf(address) ?? []))]
    .filter((address) => !seen.has(address))
    .slice(0, MAX_LISTS - seen.size);
  for (const address of lists) seen.add(address);
  const found = await Promise.all(
    lists.map(async (address) => {
      const tags = await read(address);
      if (!tags) return [];
      const own = take.flatMap((tag) => tagValues(tags, tag).filter(VALID[tag] ?? Boolean));
      return [...own, ...(await collect(tagValues(tags, 'a'), take, read, seen, depth - 1))];
    })
  );
  return found.flat();
}

/**
 * The values in `take`'s tags on these lists and the lists on them, each once (at most
 * `MAX_LIST_VALUES`). A list that isn't found gives none: an empty answer means nothing, not
 * everything.
 */
export async function resolveLists(
  lists: string | readonly string[],
  take: ListTag | readonly ListTag[],
  { relays, onChange }: ListOptions = {}
): Promise<string[]> {
  const addresses = [lists].flat();
  const tags = [take].flat();
  const versions: Versions = new Map();
  // The private items of the reader's lists, by the list's event id
  const hidden = new Map<string, SignedEvent['tags']>();
  let answer: string | undefined;
  let running = false;
  let newer = false;

  const run = async (read: Read) => {
    const values = await collect(addresses, tags, read, new Set(), MAX_DEPTH);
    return [...new Set(values)].slice(0, MAX_LIST_VALUES);
  };
  const key = (values: string[]) => [...values].sort().join('\n');

  // A newer list: the lists known are read from memory, ones it adds from the relays
  const refresh = () => {
    newer = true;
    if (!onChange || answer === undefined || running) return;
    running = true;
    newer = false;
    void run(readKnown).then((values) => {
      running = false;
      if (key(values) !== answer) {
        answer = key(values);
        onChange(values);
      }
      if (newer) refresh();
    });
  };
  const tagsOf = async (list: SignedEvent | undefined) => {
    if (!list) return undefined;
    if (!hidden.has(list.id)) {
      hidden.set(list.id, onChange ? [] : await privateTags(list));
      // The signer may ask the reader first: the public items don't wait for that
      if (onChange)
        whenPrivateTags(list, (tags) => {
          hidden.set(list.id, tags);
          if (tags.length > 0) refresh();
        });
    }
    return [...list.tags, ...(hidden.get(list.id) ?? [])];
  };
  const fromRelays = async (address: string) =>
    tagsOf(await readList(address, relays, refresh, versions));
  const readKnown = async (address: string) =>
    versions.has(address) ? tagsOf(standing(versions.get(address))) : fromRelays(address);

  let values = await run(fromRelays);
  // Without `onChange`, a newer version that came while loading is followed before returning
  // (review 6472229869): what it adds is read too, a few passes at most
  for (let pass = 0; newer && !onChange && pass < MAX_DEPTH; pass++) {
    newer = false;
    values = await run(readKnown);
  }
  answer = key(values);
  // With `onChange`, it is followed afterwards and told
  if (newer) refresh();
  return values;
}
