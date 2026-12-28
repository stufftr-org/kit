/**
 * @stufftr/calendar - Searching relays for a file's entries, and publishing the ones picked
 *
 * Published one after another: a new event, the user's own updated, a change to someone else's
 * suggested in a comment; each then answered (RSVP); at the end all of them added to the action's
 * calendars, in one new version of each. One that fails doesn't stop the rest. The signer is
 * asked for each event, so the caller can stop in between. No DOM dependencies.
 */

import { asError } from '@stufftr/core/helpers/result';
import { addressOfEvent } from '@stufftr/core/nostr/address';
import { NOBODY_PUBKEY, type NostrTag } from '@stufftr/core/nostr/event';
import { dTagOf, tagFiltersOf } from '@stufftr/core/nostr/tags';
import { CALENDAR_LISTS, createList, itemFor, listChoices, saveToChoices } from '@stufftr/list';
import { publishedManifest } from '@stufftr/manifest/postTypeRef';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { ALL_DAY_EVENT_KIND, TIMED_EVENT_KIND } from '@stufftr/plugin-date';
import { loadFieldsFor } from '@stufftr/plugins/fields';
import {
  buildPostEvents,
  type PublishRequest,
  publishPost,
  publishUpdateComment,
} from '@stufftr/posts';
import { loadManifestAt } from '@stufftr/render/byAddress';
import { DEFAULT_RELAYS, fetchEvents, getPublishRelays, type SignedEvent } from '@stufftr/signer';
import { CALENDAR_EVENT_MANIFEST } from './calendarManifest';
import { eventFacts, findEventDuplicates } from './duplicates';
import { eventValues } from './eventDifferences';
import { draftFormatId, type IcsDraft } from './ics';
import {
  type ImportChoice,
  type ImportCopy,
  type ImportEntry,
  type ImportStep,
  importDTag,
  importEntry,
  importStep,
  takenOf,
  valuesWithTaken,
} from './importEntries';
import type { ImportAction } from './importKept';
import { publishRsvp } from './rsvpRelays';

/** The post type entries are published as, and how */
export interface ImportTarget {
  post: NostrPostManifest;
  output?: PublishRequest['output'];
  /** The post type as named: its address goes into the events */
  postType?: string;
  /** Tags each event gets, by tag name */
  tags?: unknown;
  /** Relays besides the user's own; default DEFAULT_RELAYS */
  relays?: string[];
}

/** What a page says of an import: the post type by name, else calendar events */
export interface ImportSource {
  postType?: string | undefined;
  tags?: unknown;
  relays?: string[] | undefined;
}

/** The post type loaded; undefined when it isn't found */
export async function loadImportTarget({
  postType,
  tags,
  relays,
}: ImportSource): Promise<ImportTarget | undefined> {
  const loaded = postType ? await loadManifestAt(postType, relays) : undefined;
  const post = postType ? loaded?.post : CALENDAR_EVENT_MANIFEST;
  if (!post) return undefined;
  return {
    post,
    ...(loaded?.output ? { output: loaded.output } : {}),
    ...(postType ? { postType } : {}),
    ...(tags ? { tags } : {}),
    ...(relays ? { relays } : {}),
  };
}

/** The tags every event gets, as pairs */
export const importTags = (tags: unknown): NostrTag[] =>
  Object.entries(tagFiltersOf(tags)).flatMap(([name, values]) =>
    values.map((value): NostrTag => [name.slice(1), value])
  );

/** What each entry is: the user's own events by their d-tags, and what others published */
export async function findImportEntries(
  target: ImportTarget,
  drafts: readonly IcsDraft[],
  user: { pubkey?: string; copies?: Readonly<Record<string, ImportCopy>> } = {}
): Promise<ImportEntry[]> {
  const { post, relays } = target;
  const { pubkey, copies = {} } = user;
  // Private entries aren't searched for: a search tells relays about them
  const asked = drafts.filter((draft) => !draft.private);
  const ownEvents = async (): Promise<SignedEvent[]> => {
    if (!pubkey || asked.length === 0) return [];
    const filter = {
      kinds: [ALL_DAY_EVENT_KIND, TIMED_EVENT_KIND],
      authors: [pubkey],
      '#d': asked.map(({ dTag }) => dTag),
    };
    const from = await getPublishRelays(pubkey, relays ?? DEFAULT_RELAYS);
    // Every relay's answer: an event not found would be published over
    return fetchEvents(filter, from, { waitForAll: true, complete: true });
  };
  const facts = asked.map(({ dTag, formData }) =>
    eventFacts(post, formData, pubkey ? { pubkey, d: dTag } : undefined)
  );
  // Its fields read the events' values and write them as text
  await loadFieldsFor(post);
  const [own, duplicates] = await Promise.all([
    ownEvents(),
    findEventDuplicates(facts, relays ? { relays } : {}),
  ]);
  return drafts.map((draft) =>
    importEntry(post, draft, {
      ...(pubkey ? { pubkey } : {}),
      own: own.filter((event) => event.pubkey === pubkey && dTagOf(event) === draft.dTag),
      duplicates: duplicates[asked.indexOf(draft)] ?? [],
      ...(copies[draft.uid] ? { copy: copies[draft.uid] } : {}),
    })
  );
}

export interface ImportedEvent {
  uid: string;
  step: ImportStep;
  /** The event published, or the one that was there */
  event: SignedEvent;
  /** The fields taken over from the file */
  taken: readonly string[];
}

export interface ImportFailure {
  /** None: adding to the calendars failed */
  uid?: string;
  error: Error;
}

export interface ImportReport {
  done: ImportedEvent[];
  failed: ImportFailure[];
}

export interface ImportRun {
  target: ImportTarget;
  entries: readonly ImportEntry[];
  choices?: Readonly<Record<string, ImportChoice>>;
  /** Also adds them to calendars and answers them */
  action?: Pick<ImportAction, 'calendars' | 'answer'>;
  /** Before each entry, with how many are done */
  onProgress?: (done: number) => void;
  /** Each entry's event, as soon as it is there */
  onDone?: (done: ImportedEvent) => void;
  /** Stops before the next entry; what is done still goes to the calendars */
  signal?: AbortSignal;
}

const formatIdOf = (kind: number): string => (kind === ALL_DAY_EVENT_KIND ? 'all-day' : 'timed');

/** The import's tags the post's own values don't write already, as `extraTags` */
function extraTagsFor(
  target: Pick<ImportTarget, 'post' | 'tags'>,
  values: Record<string, unknown>,
  format: string
): string | undefined {
  const built = buildPostEvents(target.post, values, {
    pubkey: NOBODY_PUBKEY,
    selectedFormatId: format,
  });
  const written = 'bundle' in built ? built.bundle.events.flatMap(({ tags }) => tags) : [];
  const missing = importTags(target.tags).filter(
    ([name, value]) => !written.some((tag) => tag[0] === name && tag[1] === value)
  );
  return missing.map(([name, value]) => `${name}:${value}`).join(',') || undefined;
}

/** Publishes a new event for the entry, or the user's own again with what is taken over */
async function publishEntry(
  { target }: ImportRun,
  entry: ImportEntry,
  taken?: readonly string[]
): Promise<SignedEvent> {
  const { post, output, relays } = target;
  const { event, draft } = entry;
  const updates = taken && event;
  const values = updates ? valuesWithTaken(post, entry, taken) : { ...draft.formData };
  const format = updates ? formatIdOf(event.kind) : draftFormatId(draft);
  const extraTags = extraTagsFor(target, values, format);
  const manifestRef = publishedManifest(target.postType);
  const outcome = await publishPost({
    post,
    values,
    format,
    dTag: updates ? importDTag(entry) : draft.dTag,
    ...(updates ? { editing: true } : {}),
    ...(output ? { output } : {}),
    ...(manifestRef ? { manifestRef } : {}),
    ...(extraTags ? { extraTags } : {}),
    ...(relays ? { relays } : {}),
  });
  if ('refused' in outcome) {
    const { errors, message } = outcome.refused;
    throw new Error([message, ...Object.values(errors)].filter(Boolean).join(' '));
  }
  const [published] = outcome.events;
  if (!published) throw new Error('Nothing was published');
  return published;
}

/** What a post form of an entry starts with (`<str-post mode="compose">`'s properties) */
export interface ImportForm {
  uid: string;
  postType: string;
  format: string;
  dTag: string;
  values: Record<string, unknown>;
  extraTags?: string | undefined;
}

/** An entry to complete and publish in the form: the user's own event with what is taken over */
export function importForm(
  target: ImportTarget,
  entry: ImportEntry,
  choice?: ImportChoice
): ImportForm {
  const { draft, event, isOwn } = entry;
  const own = isOwn ? event : undefined;
  const values = own
    ? valuesWithTaken(target.post, entry, takenOf(entry, choice))
    : { ...draft.formData };
  const format = own ? formatIdOf(own.kind) : draftFormatId(draft);
  return {
    uid: draft.uid,
    postType: target.postType ?? CALENDAR_EVENT_MANIFEST.id,
    format,
    dTag: importDTag(entry),
    values,
    extraTags: extraTagsFor(target, values, format),
  };
}

async function suggestChanges(
  { target: { post } }: ImportRun,
  entry: ImportEntry,
  event: SignedEvent,
  taken: readonly string[]
): Promise<void> {
  const result = await publishUpdateComment({
    event,
    manifest: post,
    values: valuesWithTaken(post, entry, taken),
    original: eventValues(post, event),
  });
  if (!result.success) throw result.error;
}

async function runEntry(run: ImportRun, entry: ImportEntry): Promise<ImportedEvent | undefined> {
  const { uid } = entry.draft;
  const choice = run.choices?.[uid];
  const step = importStep(entry, choice);
  if (!step) return undefined;
  const { event } = entry;
  if (step === 'publish' || !event) {
    const taken = Object.keys(entry.draft.formData);
    return { uid, step: 'publish', event: await publishEntry(run, entry), taken };
  }
  const taken = takenOf(entry, choice);
  if (step === 'update' && entry.isOwn)
    return { uid, step, event: await publishEntry(run, entry, taken), taken };
  if (step === 'update') await suggestChanges(run, entry, event, taken);
  return { uid, step, event, taken };
}

/** Does with each entry what its status and the user's choice say (`importStep`) */
export async function publishImport(run: ImportRun): Promise<ImportReport> {
  const { action, target, signal } = run;
  const relays = target.relays ? { relays: target.relays } : {};
  const done: ImportedEvent[] = [];
  const failed: ImportFailure[] = [];
  for (const [index, entry] of run.entries.entries()) {
    if (signal?.aborted) break;
    run.onProgress?.(index);
    const { uid } = entry.draft;
    try {
      const imported = await runEntry(run, entry);
      if (!imported) continue;
      done.push(imported);
      run.onDone?.(imported);
      const address = addressOfEvent(imported.event);
      if (!action?.answer || !address) continue;
      const answered = await publishRsvp(address, action.answer, relays);
      if (!answered.success) failed.push({ uid, error: answered.error });
    } catch (error) {
      failed.push({ uid, error: asError(error) });
    }
  }
  const items = done.flatMap(({ event }) => addressOfEvent(event) ?? []).map((a) => itemFor(a));
  const calendars = (action?.calendars ?? []).map((address) => ({ address }));
  await saveToChoices(calendars, items, relays).catch((error: unknown) => {
    failed.push({ error: asError(error) });
  });
  return { done, failed };
}

/**
 * The calendars picked (a list field's value: addresses, and `new:<title>`), the new ones created;
 * throws when one can't be
 */
export async function importCalendars(value: unknown, relays?: string[]): Promise<string[]> {
  const addresses: string[] = [];
  for (const { address, title } of listChoices(value)) {
    if (address) {
      addresses.push(address);
      continue;
    }
    const options = { listKind: CALENDAR_LISTS, ...(relays ? { relays } : {}) };
    const created = await createList({ title: title ?? '' }, options);
    if (!created.success) throw created.error;
    addresses.push(created.data.address);
  }
  return addresses;
}
