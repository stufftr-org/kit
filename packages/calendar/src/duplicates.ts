/**
 * @stufftr/calendar - Events that may be the one being added
 *
 * Before an event is added (typed into a form, read by AI, an entry of an `.ics` file), the events
 * already on relays that may be the same one, each with why: from the same page (its source, on
 * any day), or on one of its days with the same link, a similar title or at the same place.
 * `eventFacts` reads what is compared from a form's values by the fields' `mapTo`, so any event
 * post type works; each event found says where it differs from them (`eventDifferences`). Relays are asked for the days and the pages only: never for typed text. All-day
 * events of apps that write no `D` day tags aren't found by day. No DOM dependencies.
 */

import { decodeGeohash, extractGeohash, metresBetween } from '@stufftr/core/helpers/geohash';
import { proxyOf } from '@stufftr/core/helpers/proxy';
import { textWords } from '@stufftr/core/helpers/textNormalize';
import { webUrl } from '@stufftr/core/helpers/url';
import type { UnsignedNostrEvent } from '@stufftr/core/nostr/event';
import { dTagOf } from '@stufftr/core/nostr/tags';
import { getFieldTargets } from '@stufftr/manifest/manifestMappings';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { ALL_DAY_EVENT_KIND, type DateValue, TIMED_EVENT_KIND } from '@stufftr/plugin-date';
import type { KindCheckContext } from '@stufftr/plugins/kindPublishers';
import { type FetchFilter, fetchEvents, type SignedEvent } from '@stufftr/signer';
import { agendaFilter, type CalendarEventLike, latestByAddress } from './agenda';
import { DEFAULT_EVENT_DUPLICATE_MESSAGES, type EventDuplicateMessages } from './duplicateMessages';
import { type EventDifference, eventDifferences } from './eventDifferences';
import { fromSource, importedFilter, sameUrl } from './imported';
import { draftDates, sharesDay, titleSimilarity } from './similar';

/** What events are compared by */
export interface EventFacts {
  title: string;
  when?: DateValue;
  /** Geohashes of its places */
  points: string[];
  /** Names of its places */
  places: string[];
  /** Its links, without the page it was published on first */
  links: string[];
  /** The pages it was published on first */
  sources: string[];
  /** The event itself, once published: never its own duplicate (its author and `d` tag) */
  self?: { pubkey: string; d: string };
  /** The values they were read from, for `EventDuplicate.differences` */
  form?: { post: NostrPostManifest; values: Record<string, unknown> };
}

/** Why an event may be the same one, the surest first */
export type DuplicateReason = 'page' | 'link' | 'title' | 'place';

export interface EventDuplicate<T> {
  event: T;
  /** The surest first */
  reasons: DuplicateReason[];
  /**
   * Where the draft says something else, by field: another event after all, or better data for this
   * one. None for facts without their `form`
   */
  differences: EventDifference[];
}

/** How alike titles are at least (0–1) */
const MIN_TITLE_SCORE = 0.5;
/** Points this close are one place; compared only when both geohashes are this precise */
const SAME_PLACE_METRES = 150;
const PLACE_PRECISION = 7;

const EVENT_KINDS: readonly number[] = [ALL_DAY_EVENT_KIND, TIMED_EVENT_KIND];

const texts = (value: unknown): string[] =>
  [value].flat().flatMap((v) => (typeof v === 'string' && v.trim() ? [v.trim()] : []));

const isDate = (value: unknown): value is DateValue =>
  typeof (value as DateValue | null | undefined)?.start === 'string';

const nameOf = (value: unknown): unknown => (value as { name?: unknown } | null)?.name;

/** What a form's values say of the event, read by its post type's `mapTo` */
export const eventFacts = (
  post: NostrPostManifest,
  values: Record<string, unknown>,
  self?: EventFacts['self']
): EventFacts => {
  const tagged = post.fields.map((field) => ({
    value: values[field.id],
    tags: new Set(
      getFieldTargets(field).flatMap((t) =>
        EVENT_KINDS.includes(t.kind) && t.target === 'tag' ? [t.tagName] : []
      )
    ),
  }));
  const of = (tag: string): unknown[] =>
    tagged.flatMap(({ value, tags }) => (tags.has(tag) ? [value].flat() : []));
  const sources = texts(of('proxy'));
  const when = of('start').find(isDate);
  return {
    title: texts(of('title'))[0] ?? '',
    ...(when ? { when } : {}),
    points: of('g').flatMap((value) => extractGeohash(value) ?? []),
    places: texts([...of('g').map(nameOf), ...of('location')]),
    links: texts(of('r')).filter((link) => !sources.includes(link)),
    sources,
    ...(self ? { self } : {}),
    form: { post, values },
  };
};

/** The filters relays are asked with for all drafts at once: their days and pages */
export const duplicateFilters = (drafts: readonly EventFacts[]): FetchFilter[] => {
  const days = new Set<string>();
  for (const { when } of drafts) {
    const from = when && [...draftDates(when)][0];
    if (!when || !from) continue;
    const window = { from, days: draftDates(when).size, tzid: when.tzid };
    for (const day of agendaFilter(window)['#D']) days.add(day);
  }
  const pages = importedFilter(drafts.flatMap((d) => [...d.sources, ...d.links]));
  return [
    ...(days.size > 0 ? [{ kinds: [...EVENT_KINDS], '#D': [...days] }] : []),
    ...(pages ? [pages] : []),
  ];
};

const tagValues = (event: CalendarEventLike, name: string): string[] =>
  event.tags.flatMap((t) => (t[0] === name && t[1] ? [t[1]] : []));

const placeKey = (name: string): string => textWords(name).join(' ');

/** Where the event is, by point (a town's or an area's is too coarse) or by the place's name */
const samePlace = (draft: EventFacts, event: CalendarEventLike): boolean => {
  const precise = (points: string[]) =>
    points.filter((p) => p.length >= PLACE_PRECISION).map(decodeGeohash);
  const theirs = precise(tagValues(event, 'g'));
  const near = precise(draft.points).some((a) =>
    theirs.some((b) => metresBetween(a.lat, a.lon, b.lat, b.lon) <= SAME_PLACE_METRES)
  );
  if (near) return true;
  const names = new Set(tagValues(event, 'location').map(placeKey));
  return draft.places.map(placeKey).some((key) => key && key !== 'online' && names.has(key));
};

const reasonsFor = (draft: EventFacts, event: CalendarEventLike): DuplicateReason[] => {
  const proxy = proxyOf(event.tags)?.id;
  const links = draft.links.flatMap((link) => (webUrl(link) ? [sameUrl(link)] : []));
  const page =
    draft.sources.some((source) => fromSource([event], source).length > 0) ||
    (!!proxy && links.includes(sameUrl(proxy)));
  const that = !!draft.when && sharesDay(draft.when, event);
  const link = that && !page && tagValues(event, 'r').some((r) => links.includes(sameUrl(r)));
  const title =
    that && titleSimilarity(draft.title, tagValues(event, 'title')[0] ?? '') >= MIN_TITLE_SCORE;
  return [
    ...(page ? (['page'] as const) : []),
    ...(link ? (['link'] as const) : []),
    ...(title ? (['title'] as const) : []),
    ...(that && samePlace(draft, event) ? (['place'] as const) : []),
  ];
};

const ORDER: readonly DuplicateReason[] = ['page', 'link', 'title', 'place'];

/** The events that may be the draft's, the surest first; one version per event */
export const eventDuplicates = <T extends CalendarEventLike>(
  draft: EventFacts,
  events: T[]
): EventDuplicate<T>[] => {
  const { self, form } = draft;
  const rank = ({ reasons }: { reasons: DuplicateReason[] }) =>
    ORDER.indexOf(reasons[0] ?? 'place');
  return latestByAddress(events)
    .filter((event) => !(self && event.pubkey === self.pubkey && dTagOf(event) === self.d))
    .map((event) => ({ event, reasons: reasonsFor(draft, event) }))
    .filter(({ reasons }) => reasons.length > 0)
    .sort((a, b) => rank(a) - rank(b) || b.reasons.length - a.reasons.length)
    .map((found) => ({
      ...found,
      differences: form ? eventDifferences(form.post, form.values, found.event) : [],
    }));
};

/**
 * Whether it is likely the same event: enough to ask before publishing. The place alone isn't, a
 * venue can have several events in a day
 */
export const isLikelyDuplicate = ({ reasons }: Pick<EventDuplicate<unknown>, 'reasons'>): boolean =>
  reasons.some((reason) => reason !== 'place');

/** The events on relays that may be each draft's, in the drafts' order; none when none answers */
export async function findEventDuplicates(
  drafts: readonly EventFacts[],
  options: { relays?: string[] } = {}
): Promise<EventDuplicate<SignedEvent>[][]> {
  const filters = duplicateFilters(drafts);
  const events =
    filters.length > 0
      ? await fetchEvents(filters, options.relays, { waitForAll: true }).catch(() => [])
      : [];
  return drafts.map((draft) => eventDuplicates(draft, events));
}

/** An event's title, as said in the messages */
export const duplicateTitle = (event: CalendarEventLike, m: EventDuplicateMessages): string =>
  tagValues(event, 'title')[0] ?? m.untitled;

/**
 * What the author is asked before a new event is published: the likely duplicates, or none. The calendar's kind publisher registers it; an app registers
 * `similarEventsText(messages)` again to translate it
 */
export const similarEventsText =
  (messages: EventDuplicateMessages = DEFAULT_EVENT_DUPLICATE_MESSAGES) =>
  async (event: UnsignedNostrEvent, context: KindCheckContext): Promise<string | undefined> => {
    const d = dTagOf(event);
    const facts = eventFacts(
      context.post,
      context.values,
      d ? { pubkey: context.pubkey, d } : undefined
    );
    const relays = context.relays?.length ? { relays: [...context.relays] } : {};
    const [found = []] = await findEventDuplicates([facts], relays);
    const likely = found.filter(isLikelyDuplicate);
    if (likely.length === 0) return undefined;
    const said = likely.map(
      ({ event: other, reasons }) =>
        `“${duplicateTitle(other, messages)}” (${messages.why(reasons)})`
    );
    return `${messages.found} ${said.join(', ')}.`;
  };
