/**
 * Private spaces: stores only a group can read, as places to publish to beside the relays. Views
 * and feeds read them like the relays (`addReadSource`); nothing here sends a private event to one.
 */

import { fail, ok, type Result } from '@stufftr/core/helpers/result';
import {
  addReadSource,
  getPublicKey,
  isDryRun,
  type SignedEntry,
  type SignedEvent,
  type SignedPublishResult,
  signAndPublish,
  sourcesFoundIn,
  uploadDryRunFilesOf,
} from '@stufftr/signer';
import { captureEvents } from '../capture';
import type { EventStore } from '../store';
import type { SpaceKeyProvider } from './keys';
import { isProtected } from './protected';

export interface Space {
  id: string;
  /** Shown to the user, e.g. the group's name */
  name: string;
  store: EventStore;
  readonly?: boolean;
  /**
   * The group's keys (`groupStore`'s): with them, values a page keeps in the community it runs in
   * go to this space (`@stufftr/local/browser`'s `registerCommunityKeepers`)
   */
  keys?: SpaceKeyProvider;
}

// Module state: the page's spaces, and who hears of changes
let current: readonly Space[] = [];
const listeners = new Set<() => void>();
const set = (next: readonly Space[]): void => {
  current = next;
  for (const listener of listeners) listener();
};

const sourceName = (space: Space): string => `space:${space.id}`;

/** Makes a space a place to publish to and read from; returns the function that removes it */
export function addSpace(space: Space): () => void {
  const stopReading = addReadSource({
    name: sourceName(space),
    // What its authors deleted is left out by the store itself (`groupStore`, Q40.4, #691)
    query: async (filters) => {
      const found = await space.store.query(filters);
      return found.success ? found.data : [];
    },
  });
  set([...current.filter((s) => s.id !== space.id), space]);
  return () => {
    stopReading();
    set(current.filter((s) => s !== space));
  };
}

export const spaces = (): readonly Space[] => current;

export function onSpacesChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

// Module state: what was written where in this session
const written = new Map<string, string>();

/** The space an event was read from or written to in this session */
export const spaceOf = (eventId: string | undefined): Space | undefined => {
  if (!eventId) return undefined;
  const sources = sourcesFoundIn(eventId);
  return current.find(
    (s) =>
      s.store.has?.(eventId) || written.get(eventId) === s.id || sources.includes(sourceName(s))
  );
};

async function keepInSpace(space: Space, event: SignedEvent): Promise<void> {
  // A photo added while test mode was on isn't on its server yet
  await uploadDryRunFilesOf(event);
  const kept = await space.store.publish(event);
  if (!kept.success) throw kept.error;
  written.set(event.id, space.id);
}

/**
 * Runs a publish, but everything it signs gets the `-` tag and goes to the space, also what
 * plugins publish along with it. Nothing reaches a relay.
 */
export async function publishToSpace<T>(space: Space, publish: () => Promise<T>): Promise<T> {
  if (isDryRun()) throw new Error(NOT_IN_TEST_MODE);
  const { result, events } = await captureEvents(publish, { tags: [['-']] });
  for (const { event } of [...events].reverse()) await keepInSpace(space, event);
  return result;
}

/** The spaces a post can be sent to now, by id: open here and writable; none in test mode */
export const openSpaceIds = (): string[] =>
  isDryRun() ? [] : current.filter((space) => !space.readonly).map((space) => space.id);

const NOT_IN_TEST_MODE = "Test mode can't publish to a private space";
const NOT_OPEN = "This post's private space isn't open here";

/** The space with this id; throws when it isn't open, so nothing meant for it goes public */
export function spaceById(id: string): Space {
  const space = current.find((s) => s.id === id);
  if (!space) throw new Error(NOT_OPEN);
  return space;
}

/**
 * The outbox's `space` job (#790): what sends signed events to this space, the pages a post links
 * before the post. Throws when the space isn't open, and in test mode; an event without the `-` tag
 * is refused
 */
export function spaceSender(
  id: string
): (entries: SignedEntry[]) => Promise<SignedPublishResult[]> {
  const space = spaceById(id);
  if (isDryRun()) throw new Error(NOT_IN_TEST_MODE);
  return async (entries) => {
    const results: SignedPublishResult[] = [];
    for (const { event } of [...entries].reverse()) {
      try {
        if (!isProtected(event)) throw new Error("The event isn't marked as private");
        await keepInSpace(space, event);
        results.push({ id: event.id, ok: true });
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        results.push({ id: event.id, ok: false, error: reason });
      }
    }
    return results;
  };
}

/**
 * The id of the space to publish changes of an event to, '' for the relays. A private event whose
 * space isn't open gives an id `spaceById` refuses.
 */
export const destinationOf = (event: { id?: string; tags: string[][] }): string =>
  spaceOf(event.id)?.id ?? (event.tags.some((t) => t[0] === '-') ? 'unknown' : '');

/** Publishes something about an event (a reaction, a comment) where the event is */
export const publishBeside = async <T>(
  event: { id?: string; tags: string[][] },
  publish: () => Promise<T>
): Promise<T> => {
  const id = destinationOf(event);
  return id ? publishToSpace(spaceById(id), publish) : publish();
};

/** Signs the author's private event again without the `-` tag and publishes it to relays */
export async function makePublic(
  event: SignedEvent,
  relays?: string[]
): Promise<Result<SignedEvent>> {
  if (!isProtected(event)) return fail('This is public already');
  const { kind, content, pubkey } = event;
  try {
    if ((await getPublicKey()) !== pubkey) return fail('Only its author can make it public');
    const { signedEvent, publishResults } = await signAndPublish(
      {
        kind,
        content,
        pubkey,
        created_at: Math.floor(Date.now() / 1000),
        tags: event.tags.filter((t) => t[0] !== '-') as [string, ...string[]][],
      },
      relays
    );
    return publishResults.success > 0 ? ok(signedEvent) : fail('No relay accepted it');
  } catch (error) {
    return fail(error instanceof Error ? error : String(error));
  }
}
