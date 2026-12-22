/**
 * @stufftr/map/browser - The Nostr posts about a place (reviews: posts with its `i` ids), drawn by
 * whatever feed the app has registered (`str-feed`, from `@stufftr/web`); nothing without one
 */

import { loadComponent } from '@stufftr/plugins/components';
import { type MapItem, placeIds } from '../mapItem';

/** Puts the feed in `container`; false when the app has none or the place no ids */
export async function mountPlaceReviews(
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
    tagFilters: { i: ids },
    limit: 20,
    reactionsEnabled: true,
    ...(relays ? { relays } : {}),
  });
  container.replaceChildren(element);
  return true;
}
