/** What a post to pin is called, and the event it is about (#963). No UI */

import { parseAddress } from '@stufftr/core/nostr/address';
import { filterLatestAddressableEvents } from '@stufftr/core/nostr/nip33';
import { fetchManifestForEvent } from '@stufftr/manifest/lookup';
import { ALL_DAY_EVENT_KIND, eventTiming, TIMED_EVENT_KIND } from '@stufftr/plugin-date';
import { eventTitle, targetFilters } from '@stufftr/posts';
import { DEFAULT_RELAYS, fetchEvents, type SignedEvent } from '@stufftr/signer';

const HALF_DAY = 12 * 60 * 60;

const isCalendarEvent = (kind: number | undefined): boolean =>
  kind === ALL_DAY_EVENT_KIND || kind === TIMED_EVENT_KIND;

/** What it is called by its own tags */
export const titleOf = ({ tags }: Pick<SignedEvent, 'tags'>): string =>
  eventTitle({ tags: tags.filter(([name]) => name === 'title' || name === 'name'), content: '' });

/** The calendar event a post is about: itself, or the first one it names */
export async function eventOf(
  post: SignedEvent,
  relays: string[] = DEFAULT_RELAYS
): Promise<SignedEvent | undefined> {
  if (isCalendarEvent(post.kind)) return post;
  const address = post.tags.find(
    ([name, value = '']) =>
      (name === 'a' || name === 'A') && isCalendarEvent(parseAddress(value)?.kind)
  )?.[1];
  if (!address) return undefined;
  const found = await fetchEvents(targetFilters([address]), relays).catch(() => []);
  return filterLatestAddressableEvents(found)[0];
}

/**
 * When an event is over everywhere (Unix seconds): half a day later when it only says its days, as
 * they end that much later in the last time zone, and when it doesn't say when it ends
 */
export function endOf(event: SignedEvent): number | undefined {
  const timing = eventTiming(event);
  if (!timing) return undefined;
  const { allDay, startUnix, endUnix } = timing;
  return allDay || endUnix === startUnix ? endUnix + HALF_DAY : endUnix;
}

/** The name of the post type a post was made with */
export const typeNameOf = async (post: SignedEvent, relays?: string[]): Promise<string> => {
  const found = await fetchManifestForEvent(post, relays ? { relays } : {}).catch(() => undefined);
  return found?.manifest.metadata?.name ?? '';
};

/** The start of its text */
export const textOf = ({ content }: SignedEvent): string => eventTitle({ tags: [], content }, 40);
