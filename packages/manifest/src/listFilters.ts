/**
 * @stufftr/manifest/listFilters - Which posts a list shows (`StrFeed`, `StrAgenda`, `StrGallery`,
 * `StrAggregate`, `StrMap`, `StrEntities`; #696, #1028): Nostr's own filters (NIP-01), of which a
 * post matches any (or), in each of them everything (and). What stands beside them (`postType`,
 * `kinds`, `place`, …) holds for all of them.
 *
 * Ours, on top of NIP-01's keys, inside a filter as well as beside them:
 *
 * - `{ "$list": "<address>" }` as a value: what is on that Nostr list, or the lists on it (#1031);
 * - `addresses`: events by address;
 * - `links`: what the posts link to, any of them: addresses (`#a`), event ids (`#e`) or other
 *   identifiers (NIP-73 `i` values; web links also as `#r`);
 * - `postType`: a post type's manifest address (`30078:<pubkey>:stufftr:<id>`); `manifests`: ids;
 *   their posts carry the manifest's label (`["l", "<id>", "stufftr"]`);
 * - `place`: around a point, or named so (`ListPlace`).
 *
 * `resolveFilters` reads the lists, `relayFilters` makes what relays are asked, and `matchesFilters`
 * checks an event, as relays can't check everything. A list or an id that gives nothing finds
 * nothing, never everything.
 */

import { isEventId } from '@stufftr/core/helpers/hex';
import {
  hasPlace,
  isAtPlace,
  type ListPlace,
  placeCells,
  placeTopics,
} from '@stufftr/core/helpers/placeArea';
import { isWebUrl } from '@stufftr/core/helpers/url';
import { addressOfEvent, addressParts, parseAddress } from '@stufftr/core/nostr/address';
import {
  type FetchFilter,
  type ListOptions,
  type ListTag,
  resolveLists,
  resolvePeople,
} from '@stufftr/signer';
import { eventUsesManifest, parseManifestATag, parseManifestDTag } from './nip78';

export type { ListPlace } from '@stufftr/core/helpers/placeArea';

/** The values on a Nostr list, or on several */
export interface ListRef {
  $list: string | readonly string[];
}

type Values<T> = T | ListRef | readonly (T | ListRef)[];

/** One filter as a page writes it: every key has to match */
export interface PostFilter {
  ids?: Values<string>;
  authors?: Values<string>;
  kinds?: number | readonly number[];
  since?: number;
  until?: number;
  limit?: number;
  search?: string;
  addresses?: Values<string>;
  links?: Values<string>;
  postType?: string;
  manifests?: string | readonly string[];
  place?: ListPlace;
  [tag: `#${string}`]: Values<string> | undefined;
}

/** A list's source, as props give it (values from state aren't checked: others find nothing) */
export interface ListSource extends PostFilter {
  /** Any of these; without them everything beside them matches */
  filters?: readonly PostFilter[];
}

/** A filter with its lists read */
export interface ResolvedFilter {
  ids?: string[];
  authors?: string[];
  addresses?: string[];
  links?: string[];
  manifests?: string[];
  kinds?: number[];
  since?: number;
  until?: number;
  limit?: number;
  search?: string;
  place?: ListPlace;
  tags?: Record<`#${string}`, string[]>;
}

/** A post type's manifest id, from its address; undefined when it isn't one */
export const postTypeId = (address: string): string | undefined => {
  const dTag = parseManifestATag(address)?.dTag;
  return dTag ? parseManifestDTag(dTag) : undefined;
};

/** A value as its non-empty strings: one string, or the strings of a list */
export const strings = (value: unknown): string[] =>
  [value].flat().filter((v): v is string => typeof v === 'string' && v !== '');

/**
 * The manifest ids a list's posts are made with: `postType`'s and `manifests`. A post type that
 * isn't an address stays as it is, so it finds nothing rather than everything
 */
export const listManifests = (source: { postType?: unknown; manifests?: unknown }): string[] => [
  ...new Set([
    ...strings(source.postType).map((address) => postTypeId(address) ?? address),
    ...strings(source.manifests),
  ]),
];

/** The tag a link is written with: `a` (an address), `e` (an event id), else `i` (NIP-73) */
export const linkTag = (link: string): 'a' | 'e' | 'i' =>
  addressParts(link) ? 'a' : isEventId(link) ? 'e' : 'i';

/** The lists a value names */
export const listRefsOf = (value: unknown): string[] =>
  [value]
    .flat()
    .flatMap((v) => (v && typeof v === 'object' && '$list' in v ? strings(v.$list) : []));

/** What is taken from a list, by where it stands; elsewhere a list gives nothing */
const TAKEN: Readonly<Record<string, readonly ListTag[]>> = {
  ids: ['e'],
  addresses: ['a'],
  links: ['a', 'e', 'i', 'r'],
  '#p': ['p'],
  // Whose post a comment is on (NIP-22)
  '#P': ['p'],
  '#a': ['a'],
  '#e': ['e'],
  '#t': ['t'],
  '#i': ['i'],
  '#r': ['r'],
};

/** Keys naming whose or which posts: without a value they find nothing, not everything */
const NAMING: ReadonlySet<string> = new Set([
  ...Object.keys(TAKEN).filter((key) => key !== '#t'),
  'authors',
]);

const isUnset = (value: unknown): boolean => value === undefined || value === null || value === '';

const isEmpty = (value: unknown): boolean =>
  isUnset(value) || (Array.isArray(value) && value.every(isUnset));

/** One of a page's filters: a key naming people or posts stays without a value, others don't */
const boundFilter = (filter: unknown): PostFilter =>
  Object.fromEntries(
    Object.entries(filter ?? {}).flatMap(([key, value]) =>
      !isEmpty(value) ? [[key, value]] : NAMING.has(key) ? [[key, []]] : []
    )
  ) as PostFilter;

/**
 * A page's filters, whose values may come from its state: a key naming people or posts without a
 * value (nobody is signed in) stays, as one that finds nothing; others without one are left out (no
 * topic was picked: every topic). A filter nothing is left of doesn't count beside others, as it
 * would show everything
 */
export function boundFilters(filters: unknown): PostFilter[] | undefined {
  if (!Array.isArray(filters)) return undefined;
  const bound = filters.map(boundFilter);
  const kept = bound.filter((filter) => Object.keys(filter).length > 0);
  return kept.length > 0 ? kept : bound.slice(0, 1);
}

/** A key of a component's own that names events by address, e.g. an agenda's `rsvp` */
export type AddressReader = (value: unknown, options: ListOptions) => Promise<string[]>;

export interface ResolveOptions {
  relays?: string[];
  /** A list changed: resolve again */
  onChange?: () => void;
  readers?: Readonly<Record<string, AddressReader>>;
}

const numbers = (value: unknown): number[] =>
  [value].flat().filter((v): v is number => Number.isInteger(v));

const both = (a: string[] | undefined, b: string[]): string[] =>
  a ? a.filter((value) => b.includes(value)) : b;

async function valuesOf(key: string, value: unknown, options: ListOptions): Promise<string[]> {
  const lists = listRefsOf(value);
  if (key === 'authors') return resolvePeople([...strings(value), ...lists], options);
  const listed = TAKEN[key] && lists.length ? await resolveLists(lists, TAKEN[key], options) : [];
  return [...new Set([...strings(value), ...listed])];
}

/** The keys of a filter that name no lists; undefined when one of them can't match anything */
function plainKeys(filter: PostFilter): ResolvedFilter | undefined {
  const { postType, manifests, place, search, since, until, limit, kinds } = filter;
  const given = !isUnset(postType) || !isUnset(manifests);
  const ids = given ? listManifests({ postType, manifests }) : undefined;
  const wanted = isUnset(kinds) ? undefined : numbers(kinds);
  if (ids?.length === 0 || wanted?.length === 0) return undefined;
  const times = Object.entries({ since, until, limit }).filter(([, v]) => typeof v === 'number');
  return {
    ...(ids ? { manifests: ids } : {}),
    ...(wanted ? { kinds: wanted } : {}),
    ...(place ? { place } : {}),
    ...(search?.trim() ? { search } : {}),
    ...Object.fromEntries(times),
  };
}

/** `filter` with a key's values; undefined for a key nobody knows: more would show than was asked for */
function withValues(
  filter: ResolvedFilter,
  key: string,
  found: string[],
  isAddresses: boolean
): ResolvedFilter | undefined {
  if (key.startsWith('#')) return { ...filter, tags: { ...filter.tags, [key]: found } };
  if (isAddresses) return { ...filter, addresses: both(filter.addresses, found) };
  return ['ids', 'authors', 'links'].includes(key) ? { ...filter, [key]: found } : undefined;
}

const PLAIN = new Set('postType manifests place search since until limit kinds'.split(' '));

/** One filter with its lists read; undefined when a key of it can't match anything */
async function resolved(
  filter: PostFilter,
  { relays, onChange, readers = {} }: ResolveOptions
): Promise<ResolvedFilter | undefined> {
  const options: ListOptions = {
    ...(relays ? { relays } : {}),
    ...(onChange ? { onChange: () => onChange() } : {}),
  };
  const plain = plainKeys(filter);
  if (!plain) return undefined;
  const keys = Object.entries(filter).filter(([key, v]) => !PLAIN.has(key) && v !== undefined);
  const values = await Promise.all(
    keys.map(([key, value]) => readers[key]?.(value, options) ?? valuesOf(key, value, options))
  );
  return keys.reduce<ResolvedFilter | undefined>((result, [key], index) => {
    const found = values[index] ?? [];
    if (!result || found.length === 0) return undefined;
    return withValues(result, key, found, key === 'addresses' || key in readers);
  }, plain);
}

/** Filters with their lists read, without those that can't match anything */
export const resolveFilters = async (
  filters: readonly PostFilter[],
  options: ResolveOptions = {}
): Promise<ResolvedFilter[]> =>
  (await Promise.all(filters.map((filter) => resolved(filter, options)))).flatMap(
    (filter) => filter ?? []
  );

/** Values in one relay filter at most, and of links */
const MAX_VALUES = 500;
const LINK_BATCH = 50;
/** Events asked for where only the client can tell which are at a place */
const PLACE_LIMIT = 500;
/** An agenda's days are asked for a week at a time, in this many filters at most */
const DAYS_AT_ONCE = 7;
const DAY_FILTERS = 8;

const batches = <T>(values: readonly T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(values.length / size) }, (_, i) =>
    values.slice(i * size, (i + 1) * size)
  );

/** One filter per kind of link, any of which a post may match */
const linkFilters = (links: readonly string[]): FetchFilter[] =>
  (['a', 'e', 'i', 'r'] as const).flatMap((tag) => {
    const values = links.filter((link) => (tag === 'r' ? isWebUrl(link) : linkTag(link) === tag));
    return batches(values, LINK_BATCH).map((batch) => ({ [`#${tag}`]: batch }));
  });

/** Relay filters for events by address: one per kind and author, with their d-tags */
export const addressFilters = (addresses: readonly string[]): FetchFilter[] => {
  const groups = new Map<string, { kind: number; pubkey: string; dTags: Set<string> }>();
  for (const address of addresses) {
    const parts = parseAddress(address);
    if (!parts) continue;
    const { kind, pubkey, d } = parts;
    const group = groups.get(`${kind}:${pubkey}`) ?? { kind, pubkey, dTags: new Set() };
    group.dTags.add(d);
    groups.set(`${kind}:${pubkey}`, group);
  }
  return [...groups.values()].map(({ kind, pubkey, dTags }) => ({
    kinds: [kind],
    authors: [pubkey],
    '#d': [...dTags],
  }));
};

/** The days of a filter (NIP-52's `D`) in several, each with a limit of its own (#1028) */
const byDays = (filter: FetchFilter): FetchFilter[] => {
  const days = (filter['#D'] ?? []).map(String);
  if (days.length <= DAYS_AT_ONCE) return [filter];
  const size = Math.max(DAYS_AT_ONCE, Math.ceil(days.length / DAY_FILTERS));
  return batches(days, size).map((some) => ({ ...filter, '#D': some }));
};

/**
 * The filters of a place: its cells; with names also the posts that have one as a topic, and all
 * others up to a limit, as relays can't search a `location`: `isAtPlace` picks those
 */
const placeFilters = (filter: FetchFilter, place: ListPlace | undefined): FetchFilter[] => {
  if (!hasPlace(place)) return [filter];
  const { '#g': _, ...anywhere } = filter;
  const cells = placeCells(place);
  const near = cells.length > 0 ? [{ ...filter, '#g': cells }] : [];
  const topics = placeTopics(place);
  if (topics.length === 0) return near;
  // Relays take one `#t`: with a topic asked for, the others have it
  const named = anywhere['#t'] ? [] : [{ ...anywhere, '#t': topics }];
  const limit = Math.max(anywhere.limit ?? 0, PLACE_LIMIT);
  return [...near, ...named, ...byDays({ ...anywhere, limit })];
};

/** A filter with more values than relays take, as several */
const split = (filter: FetchFilter): FetchFilter[] => {
  const long = Object.entries(filter).find(
    ([, value]) => Array.isArray(value) && value.length > MAX_VALUES
  );
  if (!long) return [filter];
  const [key, values] = long as [string, string[]];
  return batches(values, MAX_VALUES).flatMap((some) => split({ ...filter, [key]: some }));
};

const withoutUnset = (filter: FetchFilter): FetchFilter =>
  Object.fromEntries(Object.entries(filter).filter(([, value]) => value !== undefined));

/**
 * What relays are asked: at least every post that matches (`matchesFilters` checks the rest).
 * `within`: what holds for all filters. `defaults`: for the filters that don't name posts by id or
 * address, e.g. the kinds a list shows unless told, an agenda's days
 */
export function relayFilters(
  filters: readonly ResolvedFilter[],
  within: ResolvedFilter = {},
  defaults: FetchFilter = {}
): FetchFilter[] {
  return filters.flatMap((filter) => {
    const all = { ...within, ...filter };
    const { ids, authors, addresses, links, manifests, place, search, since, until, limit } = all;
    const shared = withoutUnset({
      ...within.tags,
      ...filter.tags,
      ...(manifests ? { '#l': manifests } : {}),
      ids,
      search,
      since,
      until,
    });
    if (addresses) return addressFilters(addresses).flatMap((f) => split({ ...shared, ...f }));
    const { kinds = all.kinds, ...rest } = ids ? {} : defaults;
    const filled = withoutUnset({
      ...rest,
      ...shared,
      kinds: all.kinds ?? kinds,
      authors,
      limit: limit ?? defaults.limit,
    });
    const linked = links ? linkFilters(links).map((link) => ({ ...filled, ...link })) : [filled];
    return linked.flatMap((f) => (ids ? [f] : placeFilters(f, place))).flatMap(split);
  });
}

interface MatchedEvent {
  id?: string;
  pubkey: string;
  kind: number;
  created_at: number;
  tags: string[][];
}

const has = <T>(values: readonly T[] | undefined, value: T | undefined): boolean =>
  !values || (value !== undefined && values.includes(value));

function matches(event: MatchedEvent, filter: ResolvedFilter): boolean {
  const { manifests, links } = filter;
  const tagged = (name: string, values: readonly string[]) =>
    event.tags.some((t) => t[0] === name && values.includes(t[1] ?? ''));
  return (
    has(filter.ids, event.id) &&
    has(filter.authors, event.pubkey) &&
    has(filter.kinds, event.kind) &&
    (filter.since === undefined || event.created_at >= filter.since) &&
    (filter.until === undefined || event.created_at <= filter.until) &&
    (!filter.addresses || has(filter.addresses, addressOfEvent(event))) &&
    (!manifests || manifests.some((id) => eventUsesManifest(event.tags, id))) &&
    (!links || ['a', 'e', 'i', 'r'].some((name) => tagged(name, links))) &&
    Object.entries(filter.tags ?? {}).every(([name, values]) => tagged(name.slice(1), values)) &&
    isAtPlace(event, filter.place)
  );
}

/** Whether an event matches one of the filters, and what holds for all of them */
export const matchesFilters = (
  event: MatchedEvent,
  filters: readonly ResolvedFilter[],
  within: ResolvedFilter = {}
): boolean => matches(event, within) && filters.some((filter) => matches(event, filter));

/** What an element shows: its filters (undefined: all that is `within`), and what holds for all */
export interface ListElementSource {
  filters?: PostFilter[];
  within?: PostFilter;
}

/**
 * A component's source props as its element takes them: `filters` as written, the rest that is set
 * as `within`; nothing when none is set (the element's own default)
 */
export function listElementSource(
  source: { [Key in keyof ListSource]?: unknown }
): ListElementSource {
  const { filters, ...beside } = source;
  const set = Object.entries(beside).filter(
    ([key, value]) => !isUnset(value) && !(key === 'links' && strings(value).length === 0)
  );
  const given = boundFilters(filters);
  return {
    ...(given ? { filters: given } : {}),
    ...(set.length > 0 ? { within: Object.fromEntries(set) as PostFilter } : {}),
  };
}
