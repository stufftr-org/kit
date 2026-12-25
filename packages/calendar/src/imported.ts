/**
 * @stufftr/calendar - Events already imported from a page
 *
 * An imported event names its source with NIP-48's proxy tag and links it as an `r` tag
 * (CALENDAR_EVENT_MANIFEST's Source field). Relays only index single-letter tags, so they're
 * asked by `#r` (`importedFilter`), and what comes back is matched on the proxy tag or the
 * links (`fromSource`). Before importing an event (the gigs app's AI draft, an `.ics` entry), the
 * user can RSVP to the one already there instead. No DOM dependencies.
 */

import { proxyOf } from '@stufftr/core/helpers/proxy';
import { urlKey, webUrl } from '@stufftr/core/helpers/url';
import { ALL_DAY_EVENT_KIND, TIMED_EVENT_KIND } from '@stufftr/plugin-date';
import { type CalendarEventLike, latestByAddress } from './agenda';

/** A page's URL as compared (`urlKey` of core), without its fragment */
export const sameUrl = (url: string): string => urlKey(url.replace(/#.*$/s, ''));

/** The web pages among values (sources, links): http(s) URLs, once each */
const pages = (urls: readonly unknown[]): string[] => [
  ...new Set(urls.flatMap((url) => webUrl(url) ?? [])),
];

/** Relay filter for calendar events linking any of the pages (`r` tags) */
export const importedFilter = (
  urls: readonly unknown[]
): { kinds: number[]; '#r': string[] } | undefined => {
  const found = pages(urls);
  return found.length ? { kinds: [ALL_DAY_EVENT_KIND, TIMED_EVENT_KIND], '#r': found } : undefined;
};

/** The events (newest version of each) that come from a page: their proxy tag or a link names it */
export const fromSource = <T extends CalendarEventLike>(events: T[], url: string): T[] => {
  const wanted = sameUrl(url);
  return latestByAddress(events).filter((event) => {
    const source = proxyOf(event.tags)?.id;
    if (source && sameUrl(source) === wanted) return true;
    return event.tags.some((t) => t[0] === 'r' && t[1] && sameUrl(t[1]) === wanted);
  });
};
