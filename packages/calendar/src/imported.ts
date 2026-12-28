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

/** A text without the page's link at its end, where exports (e.g. Facebook's) put it */
export const withoutEndingLink = (text: string, page: string): string => {
  const [ending = '', url = ''] = /\s*(https?:\/\/\S+)\s*$/.exec(text) ?? [];
  return webUrl(url) && sameUrl(url) === sameUrl(page) ? text.slice(0, -ending.length) : text;
};

/** The web pages among values (sources, links): http(s) URLs, once each */
const pages = (urls: readonly unknown[]): string[] => [
  ...new Set(urls.flatMap((url) => webUrl(url) ?? [])),
];

/** A page's URL as others may have written it: relays compare exactly, `sameUrl` doesn't */
const spellings = (page: string): string[] => {
  const url = new URL(page);
  const host = url.hostname.replace(/^www\./, '');
  const path = url.pathname.replace(/\/+$/, '');
  // `www.` only before a plain domain: tickets.example.com has none
  const hosts = host.split('.').length === 2 ? [host, `www.${host}`] : [url.hostname];
  const port = url.port && `:${url.port}`;
  return hosts.flatMap((name) =>
    [path, `${path}/`].map((p) => `${url.protocol}//${name}${port}${p}${url.search}`)
  );
};

/**
 * Relay filter for calendar events linking any of the pages (`r` tags), also written with or
 * without `www.` and a slash at the end
 */
export const importedFilter = (
  urls: readonly unknown[]
): { kinds: number[]; '#r': string[] } | undefined => {
  const found = [...new Set(pages(urls).flatMap((page) => [page, ...spellings(page)]))];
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
