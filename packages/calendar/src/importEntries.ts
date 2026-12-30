/**
 * @stufftr/calendar - An `.ics` file against what is published
 *
 * What each entry of a file is: new, changed in the file since it was published, published
 * already, or published by someone else, with the fields that differ. What the file said when the
 * entry was published (its copy, `importKept`) tells the file's changes from the user's own: only
 * the file's are taken over, so bands, links and a venue they added stay. No relays and no DOM.
 */

import { NOBODY_PUBKEY } from '@stufftr/core/nostr/event';
import { dTagOf } from '@stufftr/core/nostr/tags';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import {
  type DateValue,
  dateOfDayNumber,
  dayNumberOfDate,
  eventTiming,
} from '@stufftr/plugin-date';
import { buildPostEvents, fieldsNotInUpdates } from '@stufftr/posts';
import type { SignedEvent } from '@stufftr/signer';
import {
  type AgendaWindow,
  type CalendarEventLike,
  eventDates,
  latestByAddress,
  todayIn,
} from './agenda';
import { CALENDAR_EVENT_MANIFEST } from './calendarManifest';
import { type EventDuplicate, isLikelyDuplicate } from './duplicates';
import { type EventDifference, eventDifferences, eventValues, saysSame } from './eventDifferences';
import { draftFormatId, draftKind, type IcsDraft } from './ics';
import { withoutEndingLink } from './imported';

/** The days an agenda's window can have at most */
const MAX_WINDOW_DAYS = 366;

/**
 * - `new`: not found on relays
 * - `changed`: the user's own event says something else than the file
 * - `published`: the user's own event, nothing new in the file
 * - `elsewhere`: someone else published what is likely the same event
 * - `missing`: published from here before, not found now (deleted, or a relay didn't answer)
 * - `private`: marked private in the file; not offered, nor searched for
 */
export type ImportStatus = 'new' | 'changed' | 'published' | 'elsewhere' | 'missing' | 'private';

export interface ImportDifference extends EventDifference {
  /** The file changed it and the user didn't: taken over unless they say no */
  isFileChange: boolean;
  /** Can't be changed on this event: another kind of date, or not by a comment */
  isFixed: boolean;
}

export interface ImportEntry {
  draft: IcsDraft;
  status: ImportStatus;
  /** The event it is, or likely is */
  event?: SignedEvent;
  /** `event` is the user's own: a change republishes it, else it is suggested in a comment */
  isOwn: boolean;
  /** Where the file says something else than `event` */
  differences: ImportDifference[];
  /** Other events that may be the same one */
  others: EventDuplicate<SignedEvent>[];
  /** What the file said when `event` was last published from it */
  copy?: ImportCopy;
}

/** What the file said of an entry when it was published */
export type ImportCopy = Readonly<Record<string, unknown>>;

export interface FoundEvents {
  /** The user, when known */
  pubkey?: string;
  /** The user's events with the entry's d-tag */
  own: readonly SignedEvent[];
  duplicates: readonly EventDuplicate<SignedEvent>[];
  copy?: ImportCopy;
}

/** Whether an entry is over: its last day is before today (in the viewer's zone) */
export const isPastDraft = (draft: IcsDraft, today = todayIn()): boolean => {
  const { start, end } = draft.formData.when as DateValue;
  return (end || start).slice(0, 10) < today;
};

const onlyStatus = (draft: IcsDraft, status: ImportStatus): ImportEntry => ({
  draft,
  status,
  isOwn: false,
  differences: [],
  others: [],
});

function differencesFrom(
  post: NostrPostManifest,
  draft: IcsDraft,
  event: SignedEvent,
  { isOwn, copy }: { isOwn: boolean; copy?: ImportCopy }
): ImportDifference[] {
  const published = eventValues(post, event);
  const unsaid = new Set(isOwn ? [] : fieldsNotInUpdates(post, event.kind));
  const isOtherKind = event.kind !== draftKind(draft);
  const { source } = draft.formData;
  // Entries published before kept the source's link at the end of their description (#746)
  const plain = (value: unknown): unknown =>
    typeof value === 'string' && typeof source === 'string'
      ? withoutEndingLink(value, source)
      : value;
  const isSame = (a: unknown, b: unknown) => saysSame(plain(a) ?? null, plain(b) ?? null);
  return eventDifferences(post, draft.formData, event)
    .filter(({ id }) => !copy || !isSame(draft.formData[id], copy[id]))
    .map((difference) => {
      const { id } = difference;
      // An all-day event has no time, and the other way round: that is another event's kind
      const isFixed = unsaid.has(id) || (isOtherKind && id === 'when');
      return {
        ...difference,
        isFixed,
        isFileChange: !!copy && !isFixed && isSame(copy[id], published[id]),
      };
    });
}

/** What an entry is, by the events found for it */
export function importEntry(
  post: NostrPostManifest,
  draft: IcsDraft,
  { pubkey, own, duplicates, copy }: FoundEvents
): ImportEntry {
  if (draft.private) return onlyStatus(draft, 'private');
  const mine = latestByAddress([...own]);
  const likely = duplicates.filter(isLikelyDuplicate).map(({ event }) => event);
  const event =
    mine.find(({ kind }) => kind === draftKind(draft)) ??
    mine[0] ??
    likely.find((other) => other.pubkey === pubkey) ??
    // Published before and not found now: not someone else's instead
    (copy ? undefined : likely[0]);
  const others = duplicates.filter((other) => other.event !== event);
  if (!event) return { ...onlyStatus(draft, copy ? 'missing' : 'new'), others };
  const isOwn = event.pubkey === pubkey;
  const kept = isOwn && copy ? { copy } : {};
  const differences = differencesFrom(post, draft, event, { isOwn, ...kept });
  const status = isOwn ? (differences.length > 0 ? 'changed' : 'published') : 'elsewhere';
  return { draft, status, event, isOwn, differences, others, ...kept };
}

/** The fields taken over unless the user picks others: what only the file changed */
export const fileChanges = (entry: ImportEntry): string[] =>
  entry.differences.flatMap(({ id, isFileChange }) => (isFileChange ? [id] : []));

/** The event's values with the file's in the fields taken over */
export const valuesWithTaken = (
  post: NostrPostManifest,
  entry: ImportEntry,
  taken: readonly string[]
): Record<string, unknown> => ({
  ...(entry.event ? eventValues(post, entry.event) : {}),
  ...Object.fromEntries(taken.map((id) => [id, entry.draft.formData[id]])),
});

/**
 * What pressing an action does with an entry: `publish` a new event, `update` the event with what
 * is taken over (someone else's: suggest it), or `add` the event as it is: to calendars, and as
 * an answer
 */
export type ImportStep = 'publish' | 'update' | 'add';

export interface ImportChoice {
  /** Publish it though it may be there already: it is another event */
  asNew?: boolean;
  /** The fields taken over; none given: `fileChanges` */
  taken?: readonly string[];
}

export const takenOf = (entry: ImportEntry, choice: ImportChoice = {}): readonly string[] =>
  choice.taken ?? fileChanges(entry);

/** None: a private entry, or one published before and not found now, which the form can publish */
export function importStep(entry: ImportEntry, choice: ImportChoice = {}): ImportStep | undefined {
  const { status, event } = entry;
  if (status === 'private' || status === 'missing') return undefined;
  if (!event || (choice.asNew && !entry.isOwn)) return 'publish';
  return takenOf(entry, choice).length > 0 ? 'update' : 'add';
}

/** The choice after a field is ticked, to take it over, or not */
export const chooseField = (
  entry: ImportEntry,
  choice: ImportChoice,
  id: string,
  isTaken: boolean
): ImportChoice => {
  const others = takenOf(entry, choice).filter((other) => other !== id);
  return { ...choice, taken: isTaken ? [...others, id] : others };
};

/** The d-tag the entry's event has or gets */
export const importDTag = ({ event, isOwn, draft }: ImportEntry): string =>
  (isOwn && event && dTagOf(event)) || draft.dTag;

/**
 * The copy to keep once `taken` was published: what the file says now, but for the differences not
 * taken over, which stay to be said again
 */
export function copyAfter(entry: ImportEntry, taken: readonly string[]): ImportCopy {
  const open = entry.differences.flatMap(({ id }) => (taken.includes(id) ? [] : [id]));
  const { formData } = entry.draft;
  return Object.fromEntries(
    Object.keys(formData).flatMap((id) => {
      const said = open.includes(id) ? entry.copy?.[id] : formData[id];
      return said === undefined ? [] : [[id, said]];
    })
  );
}

/** The entry once `event` is its event, with what still differs from the file */
export const importedEntry = (
  post: NostrPostManifest,
  { draft, others }: ImportEntry,
  event: SignedEvent,
  copy: ImportCopy
): ImportEntry =>
  importEntry(post, draft, { pubkey: event.pubkey, own: [event], duplicates: others, copy });

/** What a list of entries can be filtered by: what is over or skipped, else the status */
export type ImportGroup = ImportStatus | 'past' | 'skipped';

export const importGroup = (
  draft: IcsDraft,
  entry: ImportEntry | undefined,
  { skipped, today = todayIn() }: { skipped: readonly string[]; today?: string }
): ImportGroup => {
  if (draft.private) return 'private';
  if (skipped.includes(draft.uid)) return 'skipped';
  return isPastDraft(draft, today) ? 'past' : (entry?.status ?? 'new');
};

/** An entry as the agenda lists it: its event as the calendar's own post type would make it */
export function draftEvent(draft: IcsDraft, untitled: string): SignedEvent | undefined {
  const values = { ...draft.formData, title: draft.formData.title || untitled };
  const built = buildPostEvents(CALENDAR_EVENT_MANIFEST, values, {
    pubkey: NOBODY_PUBKEY,
    selectedFormatId: draftFormatId(draft),
    dTag: draft.dTag,
  });
  const [event] = 'bundle' in built ? built.bundle.events : [];
  return event && { ...event, id: draft.uid, sig: '' };
}

/**
 * The windows an agenda lists events in: as long as one can be, each from the first event the one
 * before leaves out, so a file of many years has no empty ones
 */
export function agendaWindows(events: readonly CalendarEventLike[]): AgendaWindow[] {
  const dates = events
    .flatMap((event) => {
      const timing = eventTiming(event);
      return timing ? (eventDates(timing)[0] ?? []) : [];
    })
    .sort();
  const windows: { from: string; days: number }[] = [];
  let end = '';
  for (const from of dates) {
    if (from < end) continue;
    windows.push({ from, days: MAX_WINDOW_DAYS });
    end = dateOfDayNumber((dayNumberOfDate(from) ?? 0) + MAX_WINDOW_DAYS);
  }
  return windows;
}

/** One entry per UID: a repeating event's changed dates have the same one, the first is it */
export const uniqueDrafts = (drafts: readonly IcsDraft[]): IcsDraft[] =>
  [...new Map([...drafts].reverse().map((draft) => [draft.uid, draft])).values()].reverse();
