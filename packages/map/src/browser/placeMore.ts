/**
 * @stufftr/map/browser - The Nostr posts about a place (reviews: posts with its `i` ids), drawn by
 * whatever feed the app has registered (`str-feed`, from `@stufftr/web`); nothing without one
 *
 * With a post type for places, the whole page of the place instead (`str-place-detail`, from
 * `@stufftr/plugin-venue`): its facts, wiki versions, photos, reviews and events
 */

import { loadComponent } from '@stufftr/plugins/components';
import { placeKinds } from '@stufftr/plugins/kindReaders';
import { type MapItem, placeIds, placeRelays, venueOf, wikiPageOf } from '../mapItem';
import { PLACE_POST_KINDS } from '../nostrSource';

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
    kinds: [...PLACE_POST_KINDS, ...placeKinds()],
    tagFilters: { '#i': ids },
    limit: 20,
    reactionsEnabled: true,
    ...(relays ? { relays } : {}),
  });
  container.replaceChildren(element);
  return true;
}

interface PageReady {
  drawn: boolean;
  missing?: readonly string[];
}

/**
 * Puts the place's page in `container` and gives the ids of the facts it lacks; undefined when the
 * app has no element for it or there is nothing to draw
 */
async function mountPlaceDetail(
  container: HTMLElement,
  item: MapItem,
  placeType: string,
  relays?: readonly string[]
): Promise<readonly string[] | undefined> {
  const detail = await loadComponent('str-place-detail').catch(() => undefined);
  if (!detail?.tagName) return undefined;
  const element = document.createElement(detail.tagName);
  const { category, website, phone, hours } = item;
  Object.assign(element, {
    address: wikiPageOf(item),
    place: venueOf(item),
    facts: { category, website, phone, hours },
    postType: placeType,
    isPrivate: !!item.privateIds?.length,
    ...(relays ? { relays } : {}),
  });
  // The card's own facts stay until it is drawn
  element.hidden = true;
  const drawn = new Promise<PageReady>((resolve) => {
    element.addEventListener(
      'str-place-detail-ready',
      (event) => resolve((event as CustomEvent<PageReady>).detail),
      { once: true }
    );
  });
  container.replaceChildren(element);
  const ready = await drawn;
  if (!ready.drawn) return undefined;
  element.hidden = false;
  return ready.missing ?? [];
}

export interface PlaceMoreOptions {
  /** The post type of a place's page (its manifest's id or address) */
  placeType?: string;
  /** Without a page: the posts about the place */
  reviews?: boolean;
  relays?: readonly string[];
}

export interface PlaceMore {
  shows?: 'page' | 'posts';
  /** With a page: the ids of the card's facts (`placeDetails`) the page doesn't say */
  missing?: readonly string[];
}

/** What a card shows below or instead of its own facts: the place's page, else the posts about it */
export async function mountPlaceMore(
  container: HTMLElement,
  item: MapItem,
  { placeType, reviews, relays: given }: PlaceMoreOptions
): Promise<PlaceMore> {
  const relays = placeRelays(item, given);
  const missing =
    placeType && !item.offMap
      ? await mountPlaceDetail(container, item, placeType, relays)
      : undefined;
  if (missing) return { shows: 'page', missing };
  container.replaceChildren();
  return reviews && (await mountPlaceReviews(container, item, relays)) ? { shows: 'posts' } : {};
}

/** What `mountPlaceMore` depends on: another key, another mount */
export const placeMoreKey = (item: MapItem, { placeType, reviews }: PlaceMoreOptions): string =>
  placeType || reviews
    ? [placeType, reviews, item.id, ...placeIds(item), !item.privateIds?.length].join()
    : '';
