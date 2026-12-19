/**
 * @stufftr/manifest/envelopeRegistry - Envelopes an app registered by id (#698): the registry
 * (`registerManifest` of `registered`) keeps them here, and `lookup` finds a published manifest's
 * parents here before relays, so a manifest can `extends` an app's own by its id.
 */

import type { Envelope } from './envelope';

const envelopes = new Map<string, Envelope>();
const listeners = new Set<() => void>();

/** Registers an envelope under its id (or another reference, e.g. the address it came from) */
export function registerEnvelope(envelope: Envelope, ref: string = envelope.id): void {
  envelopes.set(ref, envelope);
  for (const listener of listeners) listener();
}

/** The envelope registered under this reference */
export const registeredEnvelope = (ref: string): Envelope | undefined => envelopes.get(ref);

/** Called when an envelope is registered; returns the unsubscribe */
export function onEnvelopesChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
