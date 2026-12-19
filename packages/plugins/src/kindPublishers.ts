/**
 * @stufftr/plugins/kindPublishers - How a domain publishes the posts of its kinds (Q20 on #698):
 * `publishPost` builds a post's events from its post type (`mapTo`, the templates, hooks' tags),
 * then a publisher of an event's kind adjusts or extends it before it is signed. A wiki page, for
 * example, gets its Djot content with the infobox; NIPs without one publish what `publishPost`
 * built.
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

export interface KindPublisher {
  id: string;
  kinds: readonly number[];
  /** The event as published: the one `publishPost` built, adjusted, and any events to add */
  adjust?: (
    event: UnsignedNostrEvent,
    context: KindPublisherContext
  ) => UnsignedNostrEvent[] | Promise<UnsignedNostrEvent[]>;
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
  return found?.adjust || !found ? found : publishers.load(found.id);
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
