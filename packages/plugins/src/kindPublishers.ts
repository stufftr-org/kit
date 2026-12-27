/**
 * @stufftr/plugins/kindPublishers - How a domain publishes the posts of its kinds (Q20 on #698):
 * `publishPost` builds a post's events from its post type (`mapTo`, the templates, hooks' tags),
 * then a publisher of an event's kind adjusts or extends it before it is signed. A wiki page, for
 * example, gets its Djot content with the infobox; NIPs without one publish what `publishPost`
 * built.
 *
 * A publisher may also `check` a post's events before anything runs (Q23 on #698): `publishPost`
 * calls it right after building them, before the hooks; it refuses, or says it couldn't tell
 * (`unknown`: a relay didn't answer), which never refuses on its own: `StrPost` asks the author,
 * headless publishing goes ahead with a warning. A domain's own UI calls the same check early.
 *
 * `similar` finds posts that may be the one being published; the author decides (#956).
 *
 * A later registration wins: an app can replace a domain's publisher. One with `load` is a stub
 * whose module registers the full publisher.
 */

import { createRegistry } from '@stufftr/core/helpers/registry';
import type { UnsignedNostrEvent } from '@stufftr/core/nostr/event';
import type { NostrPostManifest } from '@stufftr/manifest/types';

/** What a publisher gets besides the event */
export interface KindPublisherContext {
  /** The post type, as headless code reads it */
  post: NostrPostManifest;
  /** The values published (after the `beforePublish` hooks) */
  values: Record<string, unknown>;
  /** The author */
  pubkey: string;
}

/** What a check gets besides the event */
export interface KindCheckContext extends KindPublisherContext {
  /** A new version of a post that exists (edit), not a new post */
  editing: boolean;
  /** The relays the post goes to, if the author chose them */
  relays?: readonly string[];
}

/** A check's answer: none (fine), a refusal, or that it couldn't tell, each with its message */
export type KindCheckResult = { refused: string } | { unknown: string } | undefined;

export interface KindPublisher {
  id: string;
  kinds: readonly number[];
  /** The event as published: the one `publishPost` built, adjusted, and any events to add */
  adjust?: (
    event: UnsignedNostrEvent,
    context: KindPublisherContext
  ) => UnsignedNostrEvent[] | Promise<UnsignedNostrEvent[]>;
  /** Whether the event may be published (see the module's notes) */
  check?: (
    event: UnsignedNostrEvent,
    context: KindCheckContext
  ) => KindCheckResult | Promise<KindCheckResult>;
  /**
   * What to ask the author when posts that may be the same one are already there (a new post whose
   * type sets `askIfSimilar`, #956); none: nothing found, or it couldn't tell
   */
  similar?: (
    event: UnsignedNostrEvent,
    context: KindCheckContext
  ) => string | undefined | Promise<string | undefined>;
  load?: () => Promise<unknown>;
}

// Module state: the publishers registered on this page
const publishers = createRegistry<KindPublisher>();

/** Registers a publisher; returns the function that removes it */
export const registerKindPublisher = (publisher: KindPublisher): (() => void) =>
  publishers.register(publisher);

/** The newest publisher registered for a kind, loaded */
export async function publisherForKind(kind: number): Promise<KindPublisher | undefined> {
  const found = [...publishers.list()].reverse().find((p) => p.kinds.includes(kind));
  return found?.adjust || found?.check || found?.similar || !found
    ? found
    : publishers.load(found.id);
}

/** The events as published: each adjusted by its kind's publisher, if there is one */
export async function publishByKind(
  events: readonly UnsignedNostrEvent[],
  context: KindPublisherContext
): Promise<UnsignedNostrEvent[]> {
  const published: UnsignedNostrEvent[] = [];
  for (const event of events) {
    const adjust = (await publisherForKind(event.kind))?.adjust;
    published.push(...(adjust ? await adjust(event, context) : [event]));
  }
  return published;
}

/** The checks of the events' publishers: the first refusal, and what they couldn't tell */
export async function checkByKind(
  events: readonly UnsignedNostrEvent[],
  context: KindCheckContext
): Promise<{ refused?: string; unknown: string[] }> {
  const unknown: string[] = [];
  for (const event of events) {
    const check = (await publisherForKind(event.kind))?.check;
    const result = check ? await check(event, context) : undefined;
    if (result && 'refused' in result) return { refused: result.refused, unknown };
    if (result) unknown.push(result.unknown);
  }
  return { unknown };
}

/** What the events' publishers say of posts that may be the same ones, already there (#956) */
export async function similarByKind(
  events: readonly UnsignedNostrEvent[],
  context: KindCheckContext
): Promise<string[]> {
  const found: string[] = [];
  for (const event of events) {
    const message = await (await publisherForKind(event.kind))?.similar?.(event, context);
    if (message) found.push(message);
  }
  return found;
}
