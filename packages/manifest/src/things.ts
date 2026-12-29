/**
 * @stufftr/manifest/things - What a field's value names (a place, a beer, a performer, a book), in one
 * shape for every field type: its name, its wiki page and its ids outside Nostr (ADR-0032)
 *
 *   Tasted at: Fuga, Bratislava (https://www.openstreetmap.org/node/1)
 *   Beer: Budvar (untappd:beer:5)
 *   Tasted at: nostr:naddr1… (https://www.openstreetmap.org/node/1)
 *
 * A post has the ids as NIP-73 `i` tags and the links as `r` tags, as the thing's page would, and a line
 * that names the thing with the same ids and links, each id by its link if it has one. Field plugins only say which ids a value has and make a value of a thing
 * (`FieldPlugin.ids`); entities (`{ displayName, externalIds }`) need nothing.
 */

import { isWebUrl } from '@stufftr/core/helpers/url';
import { encodeNaddr } from '@stufftr/core/nostr/nip19';
import { idInLine } from '@stufftr/core/nostr/nip73';
import { entityFromAddress, entityFromName, refAddress, refIds } from './refValues';
import type { PostField } from './types';

/** An id outside Nostr (NIP-73 `i`) with the page about it, or a link the thing has (`r`) */
export interface ThingId {
  id: string;
  url?: string;
  /** `r`: `id` is a link; default `i` */
  tag?: 'i' | 'r';
}

export interface Thing {
  name?: string;
  /** Its wiki page's address */
  page?: string;
  ids: ThingId[];
}

/** What only the field's plugin knows of its values */
export interface ThingCodec {
  /** The ids of a value; default: its `externalIds` and `links` */
  idsOf?: (value: unknown, field: PostField) => ThingId[] | undefined;
  /** The value of a thing; default: an entity */
  fromThing?: (thing: Thing, field: PostField) => unknown;
}

/** Whether a field links the wiki pages of what it names (in an event of `kind`) */
export const linksPages = (field: Pick<PostField, 'mapTo'>, kind?: number): boolean =>
  field.mapTo.some(
    (t) => t.target === 'tag' && t.tagName === 'a' && (kind === undefined || t.kind === kind)
  );

const nameOf = (value: object): string | undefined => {
  const { displayName, name } = value as { displayName?: unknown; name?: unknown };
  const given = displayName ?? name;
  return typeof given === 'string' ? given.replace(/\s+/g, ' ').trim() || undefined : undefined;
};

/** An entity's ids, and its links */
const entityIds = (value: object): ThingId[] => {
  const { externalIds, links } = value as { externalIds?: unknown; links?: unknown };
  return [
    ...refIds({ externalIds }).map((id) => ({ id })),
    ...refIds({ links }).map((id) => ({ id, tag: 'r' as const })),
  ];
};

/** The thing a value names; undefined for none, also a nameless entity (it only keeps links) */
export function thingOf(value: unknown, field: PostField, codec?: ThingCodec): Thing | undefined {
  const page = refAddress(value);
  if (!value || typeof value !== 'object') return page ? { page, ids: [] } : undefined;
  const known = codec?.idsOf?.(value, field);
  const ids = known ?? entityIds(value);
  const name = nameOf(value) ?? (page ? undefined : known?.[0]?.id);
  return page || name ? { ...(name ? { name } : {}), ...(page ? { page } : {}), ids } : undefined;
}

/** The link as tags and lines have it: without what ends or separates a line's ids */
const linkOf = (url: string): string =>
  url.replace(/[\s(),]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`);

/** The tags of ids: `i` with the page about it, `r` for a link */
export const idTags = (ids: readonly ThingId[]): [string, ...string[]][] =>
  ids.map(({ id, url, tag = 'i' }) => (url && url !== id ? [tag, id, linkOf(url)] : [tag, id]));

/**
 * How a line names a thing: its page's mention, else its name, then its ids. Of a page's ids not those
 * that are links: they are many (a performer's sites), and the page has them
 */
export function thingText({ name, page, ids }: Thing): string {
  const naddr = page ? encodeNaddr(page) : undefined;
  const said = naddr ? `nostr:${naddr}` : name;
  if (!said) return '';
  const list = ids
    .filter(({ id }) => !naddr || !isWebUrl(id))
    .map(({ id, url }) => (url || isWebUrl(id) ? linkOf(url || id) : id))
    .filter(idInLine);
  return list.length > 0 ? `${said} (${[...new Set(list)].join(', ')})` : said;
}

/** The ids and links a line's brackets give, by the event's tags; a link no tag has is one (`r`) */
export const idsOfLine = (inLine: readonly string[], tags: readonly string[][]): ThingId[] =>
  inLine.map((said) => {
    const tag = tags.find(
      ([name, id = '', url]) =>
        (name === 'i' && url === said) || ((name === 'i' || name === 'r') && linkOf(id) === said)
    );
    const id = tag?.[1] ?? said;
    if (tag ? tag[0] === 'r' : isWebUrl(said)) return { id, tag: 'r' };
    return tag?.[2] === said ? { id, url: said } : { id };
  });

/** The field's value of a thing: its plugin's, else an entity */
export function valueOfThing(thing: Thing, field: PostField, codec?: ThingCodec): unknown {
  const own = codec?.fromThing?.(thing, field);
  if (own !== undefined) return own;
  const ids = thing.ids.flatMap(({ id, tag }) => (tag === 'r' ? [] : [id]));
  const links = thing.ids.flatMap(({ id, tag }) => (tag === 'r' ? [id] : []));
  return thing.page
    ? { ...entityFromAddress(thing.page), externalIds: ids }
    : entityFromName({ name: thing.name ?? '', ids, links });
}
