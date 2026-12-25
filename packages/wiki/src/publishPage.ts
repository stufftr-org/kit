/**
 * Publishing a wiki page outside `StrPost` (which publishes with `publishPost`): the manifest's
 * `beforePublish` actions first (e.g. venue fields creating their venue pages), the page built
 * again with what they linked, signed and published, then the `afterPublish` actions (e.g.
 * saving it to lists). Actions publish within their output contracts (#598).
 */

import type { UnsignedNostrEvent } from '@stufftr/core/nostr/event';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { runAfterPublish, runBeforePublish } from '@stufftr/plugins/publish';
import {
  getPublicKey,
  getPublishRelays,
  type PublishResults,
  publishEvent,
  publishToRelays,
  type SignedEvent,
  signEvent,
} from '@stufftr/signer';

/** Tags added to an event, without duplicating any it has */
export const withHookTags = (
  tags: [string, ...string[]][],
  added: [string, ...string[]][]
): [string, ...string[]][] => {
  const key = (t: string[]) => t.join('\u0000');
  const existing = new Set(tags.map(key));
  return [...tags, ...added.filter((t) => !existing.has(key(t)))];
};

export interface WikiPublishInput {
  manifest: NostrPostManifest;
  formData: Record<string, unknown>;
  /** Builds the page from form data (the composer's _buildEvent) */
  build: (formData: Record<string, unknown>) => { unsignedEvent: UnsignedNostrEvent; dTag: string };
  /** Wiki relays (where entities are looked up); the author's own relays are added */
  relays: string[];
  /** Thrown when no relay accepted the page */
  publishFailed: string;
  /** The author's choices for actions that sign events, by step id */
  choices?: Record<string, boolean>;
}

export interface WikiPublishResult {
  unsignedEvent: UnsignedNostrEvent;
  dTag: string;
  signedEvent: SignedEvent;
  publishResults: PublishResults;
  /** After-publish steps that failed; the page is out either way */
  afterPublishErrors: Error[];
}

export async function publishWikiPage(input: WikiPublishInput): Promise<WikiPublishResult> {
  const steps = { pubkey: await getPublicKey(), publish: publishEvent, choices: input.choices };
  const hooks = await runBeforePublish(input.manifest, input.formData, steps);
  const { unsignedEvent, dTag } = input.build(hooks.formData);
  unsignedEvent.tags = withHookTags(unsignedEvent.tags as [string, ...string[]][], hooks.tags);
  const signedEvent = await signEvent(unsignedEvent);
  const relays = await getPublishRelays(signedEvent.pubkey, input.relays);
  const publishResults = await publishToRelays(signedEvent, relays);
  if (publishResults.success === 0) throw new Error(input.publishFailed);
  const afterPublishErrors = await runAfterPublish(input.manifest, hooks.formData, {
    ...steps,
    events: [signedEvent],
  });
  return { unsignedEvent, dTag, signedEvent, publishResults, afterPublishErrors };
}
