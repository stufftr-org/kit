/**
 * @stufftr/map/browser - The Nostr posts about a place (reviews: posts with its `i` ids), drawn by
 * whatever feed the app has registered (`str-feed`, from `@stufftr/web`); nothing without one
 *
 * With a post type for places, the whole page of the place instead (`str-place-detail`, from
 * `@stufftr/plugin-venue`): its facts, wiki versions, photos, reviews and events
 */

import { loadComponent } from '@stufftr/plugins/components';
import { type MapItem, placeIds, venueOf, wikiPageOf } from '../mapItem';

/** Puts the feed in `container`; false when the app has none or the place no ids */
async function mountPlaceReviews(
  container: HTMLElement,
  item: MapItem,
  relays?: readonly string[]
): Promise<boolean> {
  const ids = placeIds(item);
  const feed = ids.length > 0 ? await loadComponent('str-feed').catch(() => undefined) : undefined;
  if (!feed?.tagName) return false;
  const element = document.createElement(feed.tagName);
  Object.assign(element, {
    kinds: [1],
    tagFilters: { '#i': ids },
    limit: 20,
    reactionsEnabled: true,
    ...(relays ? { relays } : {}),
  });
  container.replaceChildren(element);
  return true;
}

/** Puts the place's page in `container`; false when the app has no element for it or nothing to draw */
async function mountPlaceDetail(
  container: HTMLElement,
  item: MapItem,
  placeType: string,
  relays?: readonly string[]
): Promise<boolean> {
  const detail = await loadComponent('str-place-detail').catch(() => undefined);
  if (!detail?.tagName) return false;
  const element = document.createElement(detail.tagName);
  const { category, website, phone, hours } = item;
  Object.assign(element, {
    address: wikiPageOf(item),
    place: venueOf(item),
    facts: { category, website, phone, hours },
    postType: placeType,
    ...(relays ? { relays } : {}),
  });
  // The card's own facts stay until it is drawn
  element.hidden = true;
  const drawn = new Promise<boolean>((resolve) => {
    element.addEventListener(
      'str-place-detail-ready',
      (event) => resolve((event as CustomEvent<{ drawn: boolean }>).detail.drawn),
      { once: true }
    );
  });
  container.replaceChildren(element);
  if (!(await drawn)) return false;
  element.hidden = false;
  return true;
}

export interface PlaceMoreOptions {
  /** The post type of a place's page (its manifest's id or address) */
  placeType?: string;
  /** Without a page: the posts about the place */
  reviews?: boolean;
  relays?: readonly string[];
}

/** What a card shows below or instead of its own facts: the place's page, else the posts about it */
export async function mountPlaceMore(
  container: HTMLElement,
  item: MapItem,
  { placeType, reviews, relays }: PlaceMoreOptions
): Promise<'page' | 'posts' | undefined> {
  if (placeType && !item.offMap && (await mountPlaceDetail(container, item, placeType, relays)))
    return 'page';
  container.replaceChildren();
  return reviews && (await mountPlaceReviews(container, item, relays)) ? 'posts' : undefined;
}

/** What `mountPlaceMore` depends on: another key, another mount */
export const placeMoreKey = (item: MapItem, { placeType, reviews }: PlaceMoreOptions): string =>
  placeType || reviews ? [placeType, reviews, item.id, ...placeIds(item)].join() : '';
