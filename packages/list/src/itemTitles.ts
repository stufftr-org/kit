/**
 * @stufftr/list - what a list item is called
 *
 * Items are addresses or ids; to show them, fetch their events and take a title.
 * Wiki entities are looked up by d-tag (every author's version), like the list compares them; a
 * place saved by its id has the title of its wiki page, else its name on its map (`placeNames`).
 */

import { newestOf } from '@stufftr/core/helpers/compare';
import { parseAddress } from '@stufftr/core/nostr/address';
import { tagValue } from '@stufftr/core/nostr/tags';
import { type PlaceNameStore, placeNames } from '@stufftr/map';
import { DEFAULT_RELAYS, type FetchFilter, fetchEvents } from '@stufftr/signer';
import { pageFilters, pagesOfItem } from './itemPages';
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

/** The newest of `events` that `item` refers to; for a place's id, the place's wiki page */
export function eventForItem(item: ListItem, events: ListEvent[]): ListEvent | undefined {
  if (item.tag === 'i') return newestOf(pagesOfItem(item, events));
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
  /** The wiki pages found, which say which items are one place (`sameItem`, `distinctItems`) */
  pages: ListEvent[];
}

export interface ItemInfoOptions {
  relays?: string[];
  /** Where names of places are kept on the device; default `localStorage` when there is one */
  store?: PlaceNameStore;
}

/** What `items` are called, and the wiki pages about them */
export async function fetchItemInfo(
  items: ListItem[],
  { relays = DEFAULT_RELAYS, store }: ItemInfoOptions = {}
): Promise<ItemInfo> {
  const filters = itemFilters(items);
  const events = filters.length > 0 ? await fetchEvents(filters, relays, { waitForAll: true }) : [];
  const titles = new Map<string, string>();
  const unnamed: ListItem[] = [];
  for (const item of items) {
    const event = eventForItem(item, events);
    if (event) titles.set(item.value, eventTitle(event));
    else if (item.tag === 'i') unnamed.push(item);
  }
  const places = unnamed.map(({ value, url }) => ({ id: value, url }));
  for (const [id, name] of await placeNames(places, store)) titles.set(id, name);
  return { titles, pages: events.filter((event) => event.kind === WIKI_KIND) };
}

/** Titles of `items`, by item value; items that weren't found are left out */
export const fetchItemTitles = async (
  items: ListItem[],
  relays: string[] = DEFAULT_RELAYS
): Promise<Map<string, string>> => (await fetchItemInfo(items, { relays })).titles;
