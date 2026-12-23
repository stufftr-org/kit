/**
 * Events published before a test, signed with a throwaway key and put on the local relay
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { envelopeToEvent } from '@stufftr/manifest/envelopeNostr';
import { finalizeEvent } from 'nostr-tools/pure';
import type { LocalRelay, RelayEvent } from './localRelay';
import type { TestKey } from './testSigner';

const MANIFESTS = join(import.meta.dirname, '../../../tools/manifest-creator/lib/manifests');

/** A manifest of the manifest creator's examples, by file name */
export const exampleManifest = (file: string): Record<string, unknown> =>
  JSON.parse(readFileSync(join(MANIFESTS, file), 'utf8'));

type Unsigned = Parameters<typeof finalizeEvent>[0];

/** Signs an event with the key and puts it on every relay */
export function seedEvent(relay: LocalRelay, key: TestKey, event: Unsigned): RelayEvent {
  const signed = finalizeEvent(event, key.secret) as RelayEvent;
  relay.seed(signed);
  return signed;
}

/** Publishes a manifest (an envelope) as the key's post type; returns its `30078:` address */
export function seedManifest(
  relay: LocalRelay,
  key: TestKey,
  manifest: Record<string, unknown>,
  createdAt?: number
): string {
  const envelope = manifest as unknown as Parameters<typeof envelopeToEvent>[0];
  const event = envelopeToEvent(envelope, key.pubkey);
  seedEvent(relay, key, { ...event, created_at: createdAt ?? event.created_at });
  return `30078:${key.pubkey}:stufftr:${manifest.id as string}`;
}
