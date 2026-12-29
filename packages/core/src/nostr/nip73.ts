/**
 * @stufftr/core/nostr - NIP-73 external content IDs: the `k` tag next to `i` tags
 *
 * NIP-73 pairs each `i` tag (an external ID) with a `k` tag naming its kind, so relays can
 * return every event about, e.g., any country (`#k: ["iso3166"]`). The kind is the ID's
 * prefix: `iso3166:CZ` → `iso3166`, `podcast:item:guid:…` → `podcast:item:guid`; a URL is
 * `web`, a hashtag (`#topic`) is `#`, an OpenStreetMap ID of any type `osm`. Our own namespaces
 * follow the same rule (`gcid:…` → `gcid`).
 */

import { isWebUrl } from '../helpers/url';
import { WIKI_KIND } from './nip54';
import { tagValue } from './tags';

type Tag = [string, ...string[]];

/** IDs whose kind is their scheme alone: OpenStreetMap's have a type, a DOI may have colons */
const BY_SCHEME = /^(osm|doi):./;

/** The NIP-73 kind of an external ID (an `i` tag value); undefined when it has none */
export const externalIdKind = (id: string): string | undefined => {
  if (/^https?:\/\//i.test(id)) return 'web';
  if (id.startsWith('#')) return id.length > 1 ? '#' : undefined;
  const scheme = BY_SCHEME.exec(id)?.[1];
  if (scheme) return scheme;
  const last = id.lastIndexOf(':');
  return last > 0 ? id.slice(0, last) : undefined;
};

/** The tags with a `k` tag for each kind of their `i` tags that has none yet, after the others */
export const withExternalIdKinds = <T extends readonly string[]>(tags: T[]): (T | Tag)[] => {
  const kinds = new Set(tags.filter((t) => t[0] === 'k' && t[1]).map((t) => t[1] as string));
  const added: Tag[] = [];
  for (const tag of tags) {
    if (tag[0] !== 'i' || !tag[1]) continue;
    const kind = externalIdKind(tag[1]);
    if (!kind || kinds.has(kind)) continue;
    kinds.add(kind);
    added.push(['k', kind]);
  }
  return added.length ? [...tags, ...added] : tags;
};

const ID_IN_LINE = String.raw`[a-z][a-z0-9.+-]*:[^\s(),]+`;
/** Ids and links in brackets that end a line: `(https://…, untappd:beer:5)` */
const LINE_IDS = new RegExp(String.raw`^(.*?)\s*\((${ID_IN_LINE}(?:,\s*${ID_IN_LINE})*)\)\s*$`);
const ONE_ID = new RegExp(`^${ID_IN_LINE}$`);

/** Whether a line's brackets can hold an id or link */
export const idInLine = (id: string): boolean => ONE_ID.test(id);

/** A line without the ids and links in brackets at its end, and those */
export function splitLineIds(line: string): { text: string; ids: string[] } {
  const [, text = '', ids = ''] = LINE_IDS.exec(line) ?? [];
  return ids ? { text, ids: ids.split(/,\s*/) } : { text: line, ids: [] };
}

const LABELED = /^[^:]+:\s*\S/;

/**
 * An event's tags without the ids that a line of its text names something by, itself or by their link:
 * `["i", "osm:node:1", <url>]` with `Tasted at: Fuga (<url>)`. They are what the line names (ADR-0032),
 * not what the event is about
 */
export function tagsWithoutLineIds<T extends readonly string[]>(event: {
  content: string;
  tags: readonly T[];
}): T[] {
  const said = new Set(
    event.content.split('\n').flatMap((line) => {
      const { text, ids } = splitLineIds(line);
      return LABELED.test(text) ? ids : [];
    })
  );
  return event.tags.filter(
    ([name, id = '', url = '']) => !(name === 'i' && (said.has(id) || said.has(url)))
  );
}

const idsOf = (tags: readonly (readonly string[])[]): string[] =>
  tags.flatMap(([name, value]) => (name === 'i' && value ? [value] : []));

/** The links of a page (`r` tags) */
export const pageLinks = (tags: readonly (readonly string[])[]): string[] =>
  tags.flatMap(([name, link]) => (name === 'r' && link ? [link] : []));

/** The ids and links a wiki page is found by (`pageFilters`) */
export const pageIds = (tags: readonly (readonly string[])[]): string[] => [
  ...idsOf(tags),
  ...pageLinks(tags),
];

/** The filters for the wiki pages with one of `ids`; a link may be an id of the page too */
export const pageFilters = (ids: readonly string[]) => {
  const links = ids.filter(isWebUrl);
  return [
    ...(ids.length > 0 ? [{ kinds: [WIKI_KIND], '#i': [...new Set(ids)] }] : []),
    ...(links.length > 0 ? [{ kinds: [WIKI_KIND], '#r': [...new Set(links)] }] : []),
  ];
};

/** NIP-73's country identifier (`iso3166:TH`) */
const COUNTRY = /^iso3166:/i;
/** A place's ids: its country's, and our namespaces for the place itself (OpenStreetMap, Wikidata) */
const PLACE = /^(iso3166|osm|wikidata):/i;

/**
 * The `i` ids that say what an event is about, not where it is. An event at a place or in a city (a
 * `g` geohash) also names its country, and isn't about it. One that names only a country is about it,
 * unless it has a title of its own: a musician's page names their country, a page titled like its
 * `location` is the country's
 */
export function subjectIds(tags: readonly (readonly string[])[]): string[] {
  const ids = idsOf(tags);
  if (tagValue(tags, 'g')) return ids.filter((id) => !COUNTRY.test(id));
  const [title, location] = [tagValue(tags, 'title'), tagValue(tags, 'location')];
  const elsewhere = title !== undefined && location !== undefined && title !== location;
  return elsewhere && ids.some((id) => COUNTRY.test(id))
    ? ids.filter((id) => !PLACE.test(id))
    : ids;
}

/** Ids that many things share, so none is known by them: a country, an area, a topic */
const SHARED = /^(iso3166:|geo:|#)/i;

/** An `i` value as we write it: `osm:123` from before types were added is a node */
export const normalizeExternalId = (id: string): string =>
  /^osm:\d+$/.test(id) ? id.replace(':', ':node:') : id;

/** The `i` ids that name one thing (a place, a book), so events with the same one are about the same */
export const identityIds = (tags: readonly (readonly string[])[]): string[] =>
  idsOf(tags).flatMap((id) => (SHARED.test(id) ? [] : [normalizeExternalId(id)]));
