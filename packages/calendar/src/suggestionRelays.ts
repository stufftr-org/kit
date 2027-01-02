/**
 * @stufftr/calendar - Reading and publishing what is suggested for a calendar (`./suggestions`),
 * through the signer, so test mode and the user's relays apply. What the owner declined without
 * telling anybody is kept privately for them. No DOM dependencies.
 */

import { asError, fail, type Result } from '@stufftr/core/helpers/result';
import { COMMENT_KIND } from '@stufftr/core/nostr/comments';
import type { UnsignedNostrEvent } from '@stufftr/core/nostr/event';
import {
  type BookmarkList,
  CALENDAR_KIND,
  CALENDAR_LISTS,
  currentLists,
  fetchLists,
  hasItem,
  itemFor,
} from '@stufftr/list';
import { deletionFilters, readKeptValue, withoutDeleted, writeKeptValue } from '@stufftr/local';
import { ALL_DAY_EVENT_KIND, TIMED_EVENT_KIND } from '@stufftr/plugin-date';
import { readFollows } from '@stufftr/plugin-profile';
import { buildReactionEvent } from '@stufftr/posts';
import {
  DEFAULT_RELAYS,
  fetchEvents,
  fetchUserRelays,
  getPublicKey,
  getPublishRelays,
  knownPublicKey,
  type SignedEvent,
  signAndPublish,
} from '@stufftr/signer';
import {
  type Suggestion,
  suggestionAnswer,
  suggestionComment,
  suggestionsFor,
} from './suggestions';

export interface SuggestionRelayOptions {
  /** Relays besides the calendar owner's and the user's own; default DEFAULT_RELAYS */
  relays?: string[];
}

const REACTION_KIND = 7;
const DECLINED_KEY = 'stufftr-suggestions-declined';

/** A calendar by its address, in its newest version */
export async function fetchCalendar(
  address: string,
  { relays }: SuggestionRelayOptions = {}
): Promise<BookmarkList | undefined> {
  const [, pubkey = ''] = address.split(':');
  const lists = await fetchLists(pubkey, { relays, listKind: CALENDAR_LISTS });
  return lists.find((list) => list.address === address);
}

/** The calendars of the people the user follows, without those that have the event already */
export async function fetchFollowedCalendars(
  event: string,
  { relays = DEFAULT_RELAYS }: SuggestionRelayOptions = {}
): Promise<BookmarkList[]> {
  const me = knownPublicKey();
  const authors = me ? (await readFollows(me, relays)).filter((pubkey) => pubkey !== me) : [];
  if (authors.length === 0) return [];
  const events = await fetchEvents({ kinds: [CALENDAR_KIND], authors }, relays, {
    waitForAll: true,
  });
  return currentLists(events).filter((list) => list.title && !hasItem(list, itemFor(event)));
}

/** What the user declined without telling anybody, as `<calendar> <event>` */
async function readDeclined(): Promise<Result<string[]>> {
  const kept = await readKeptValue('private', DECLINED_KEY);
  if (!kept.success) return kept;
  const data = Array.isArray(kept.data) ? kept.data : [];
  return { success: true, data: data.filter((key): key is string => typeof key === 'string') };
}

export interface CalendarSuggestions {
  calendar: BookmarkList;
  /** By people the calendar's owner follows first */
  suggestions: Suggestion[];
  /** Whom the owner follows */
  followed: ReadonlySet<string>;
}

/** What is suggested for the calendar at `address`; undefined when there is no such calendar */
export async function fetchSuggestions(
  address: string,
  options: SuggestionRelayOptions = {}
): Promise<CalendarSuggestions | undefined> {
  const calendar = await fetchCalendar(address, options);
  if (!calendar) return undefined;
  const { pubkey } = calendar;
  const relays = await fetchUserRelays(pubkey, options.relays ?? DEFAULT_RELAYS);
  const read = (filters: Parameters<typeof fetchEvents>[0]) =>
    fetchEvents(filters, relays, { waitForAll: true });
  const found = await read([
    { kinds: [COMMENT_KIND], '#A': [address] },
    { kinds: [ALL_DAY_EVENT_KIND, TIMED_EVENT_KIND], '#a': [address] },
  ]);
  const there = found.length > 0 ? withoutDeleted(found, await read(deletionFilters(found))) : [];
  const open = suggestionsFor(calendar, there);
  const ids = open.flatMap(({ from }) => from.map(({ event }) => event.id));
  const [answers, follows, declined] = await Promise.all([
    ids.length === 0
      ? []
      : read([
          { kinds: [REACTION_KIND, COMMENT_KIND], authors: [pubkey], '#e': ids },
          { kinds: [REACTION_KIND], authors: [pubkey], '#a': open.map((s) => s.address) },
        ]),
    readFollows(pubkey, relays),
    knownPublicKey() === pubkey ? readDeclined() : undefined,
  ]);
  const hidden = new Set(declined?.success ? declined.data : []);
  const followed = new Set([pubkey, ...follows]);
  const isFollowed = ({ from }: Suggestion) =>
    from.some(({ event }) => followed.has(event.pubkey)) ? 0 : 1;
  const suggestions = suggestionsFor(calendar, there, answers)
    .filter((suggestion) => !hidden.has(`${address} ${suggestion.address}`))
    .sort((a, b) => isFollowed(a) - isFollowed(b));
  return { calendar, suggestions, followed };
}

/** Signs and publishes to the user's relays and those the calendar's owner reads */
async function publish(
  event: UnsignedNostrEvent,
  owner: string,
  { relays = DEFAULT_RELAYS }: SuggestionRelayOptions
): Promise<Result<SignedEvent>> {
  const own = await getPublishRelays(event.pubkey, relays);
  const all = await fetchUserRelays(owner, own);
  const { signedEvent, publishResults } = await signAndPublish(event, all);
  if (publishResults.success === 0) return fail('No relay accepted it');
  return { success: true, data: signedEvent };
}

const attempt = async <T>(run: () => Promise<Result<T>>): Promise<Result<T>> => {
  try {
    return await run();
  } catch (error) {
    return fail(asError(error));
  }
};

/** Suggests the event at `address` for somebody's calendar: a public comment on it */
export const suggestEvent = (
  calendar: BookmarkList,
  address: string,
  options: SuggestionRelayOptions & { note?: string } = {}
): Promise<Result<SignedEvent>> =>
  attempt(async () => {
    const pubkey = await getPublicKey();
    const comment = suggestionComment(calendar, address, pubkey, { note: options.note });
    return publish(comment, calendar.pubkey, options);
  });

/** The calendar's owner says no without telling anybody: kept privately for them */
export const hideSuggestion = (
  calendar: BookmarkList,
  { address }: Suggestion,
  label: string
): Promise<Result<unknown>> =>
  attempt(async () => {
    // Unreadable isn't empty: writing over it would show the others again
    const declined = await readDeclined();
    if (!declined.success) return declined;
    const next = [...new Set([...declined.data, `${calendar.address} ${address}`])];
    return writeKeptValue('private', DECLINED_KEY, next, { label });
  });

/**
 * The calendar's owner says no for everybody to see: with a `text`, an answer to each comment that
 * suggests it; else a 👎 on each comment, or on the event whose author asked
 */
export const declineSuggestion = (
  calendar: BookmarkList,
  { from }: Suggestion,
  options: SuggestionRelayOptions & { text?: string } = {}
): Promise<Result<unknown>> =>
  attempt(async () => {
    const { text } = options;
    for (const { event } of from) {
      const answer =
        text && event.kind === COMMENT_KIND
          ? suggestionAnswer(calendar, event, text)
          : buildReactionEvent(event, '👎', calendar.pubkey);
      const published = await publish(answer, event.pubkey, options);
      if (!published.success) return published;
    }
    return { success: true, data: undefined };
  });
