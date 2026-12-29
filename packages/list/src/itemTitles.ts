/**
 * @stufftr/list - what a list item is called
 *
 * Items are addresses or ids; to show them, fetch their events and take a title.
 * Wiki entities are looked up by d-tag (every author's version), like the list compares them;
 * something saved by its id has the title of its wiki page, else what the field plugin that knows
 * such ids calls it (`ids`, e.g. the venue field for `osm:node:1`).
 */

import { newestOf } from '@stufftr/core/helpers/compare';
import { parseAddress } from '@stufftr/core/nostr/address';
import { tagValue } from '@stufftr/core/nostr/tags';
import { loadFieldOfId } from '@stufftr/plugins/fields';
import type { FieldPlugin } from '@stufftr/plugins/types';
import { DEFAULT_RELAYS, type FetchFilter, fetchEvents, fetchProfiles } from '@stufftr/signer';
import { isOutside, pageFilters, pagesOfItem } from './itemPages';
import { type ListEvent, type ListItem, WIKI_KIND } from './types';

/** An event's `title` tag, else its d-tag, else the start of its content */
export function eventTitle(event: ListEvent): string {
  const title = tagValue(event.tags, 'title') || tagValue(event.tags, 'd');
  if (title) return title;
  const text = event.content.trim().replace(/\s+/g, ' ');
  return text.length > 80 ? `${text.slice(0, 79)}…` : text;
}

/** Filters that find the events of `items` */
export function itemFilters(items: ListItem[]): FetchFilter[] {
  const ids: string[] = [];
  const filters = pageFilters(items);
  for (const item of items) {
    if (item.tag === 'e') ids.push(item.value);
    const address = item.tag === 'a' ? parseAddress(item.value) : undefined;
    if (!address || address.kind === WIKI_KIND) continue;
    filters.push({ kinds: [address.kind], authors: [address.pubkey], '#d': [address.d] });
  }
  if (ids.length > 0) filters.push({ ids });
  return filters;
}

/** The newest of `events` that `item` refers to; for an id, the wiki page that has it */
export function eventForItem(item: ListItem, events: ListEvent[]): ListEvent | undefined {
  if (isOutside(item)) return newestOf(pagesOfItem(item, events));
  const address = item.tag === 'a' ? parseAddress(item.value) : undefined;
  const isItem = (event: ListEvent): boolean => {
    if (item.tag === 'e') return event.id === item.value;
    if (!address || event.kind !== address.kind || tagValue(event.tags, 'd') !== address.d) {
      return false;
    }
    return address.kind === WIKI_KIND || event.pubkey === address.pubkey;
  };
  return newestOf(events.filter(isItem));
}

export interface ItemInfo {
  /** By item value; items that weren't found are left out */
  titles: Map<string, string>;
  /** Pages to open for items saved by an id without a wiki page, by item value */
  urls: Map<string, string>;
  /** The wiki pages found, which say which items are one thing (`sameItem`, `distinctItems`) */
  pages: ListEvent[];
}

/** What field plugins say about `items` saved by an id: an id no plugin knows is left out */
async function describeIds(items: readonly ListItem[]) {
  const byField = new Map<FieldPlugin, ListItem[]>();
  for (const item of items) {
    const field = await loadFieldOfId(item.value).catch(() => undefined);
    if (field?.ids?.describe) byField.set(field, [...(byField.get(field) ?? []), item]);
  }
  const found = await Promise.all(
    [...byField].map(([field, own]) =>
      field.ids
        ?.describe?.(own.map(({ value, url }) => ({ id: value, url })))
        .catch(() => undefined)
    )
  );
  return new Map(found.flatMap((described) => [...(described ?? [])]));
}

/** The names of the people among `items` */
async function peopleNames(items: ListItem[], relays: string[]): Promise<Map<string, string>> {
  const people = items.flatMap(({ tag, value }) => (tag === 'p' ? [value] : []));
  if (people.length === 0) return new Map();
  const profiles = await fetchProfiles(people, { relays }).catch(() => new Map());
  return new Map(
    [...profiles].flatMap(([pubkey, { display_name, name }]) => {
      const called = display_name || name;
      return called ? [[pubkey, called] as const] : [];
    })
  );
}

/** What `items` are called, and the wiki pages about them */
export async function fetchItemInfo(
  items: ListItem[],
  { relays = DEFAULT_RELAYS }: { relays?: string[] } = {}
): Promise<ItemInfo> {
  const filters = itemFilters(items);
  const events = filters.length > 0 ? await fetchEvents(filters, relays, { waitForAll: true }) : [];
  const titles = await peopleNames(items, relays);
  const urls = new Map<string, string>();
  const unnamed: ListItem[] = [];
  for (const item of items) {
    const event = eventForItem(item, events);
    if (event) titles.set(item.value, eventTitle(event));
    else if (isOutside(item)) unnamed.push(item);
  }
  for (const [id, { title, url }] of await describeIds(unnamed)) {
    if (title) titles.set(id, title);
    if (url) urls.set(id, url);
  }
  return { titles, urls, pages: events.filter((event) => event.kind === WIKI_KIND) };
}

/** Titles of `items`, by item value; items that weren't found are left out */
export const fetchItemTitles = async (
  items: ListItem[],
  relays: string[] = DEFAULT_RELAYS
): Promise<Map<string, string>> => (await fetchItemInfo(items, { relays })).titles;
