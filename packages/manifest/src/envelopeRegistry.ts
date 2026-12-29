/**
 * @stufftr/manifest/envelopeRegistry - Envelopes an app registered by id (#698): the registry
 * (`registerManifest` of `registered`) keeps them here, and `lookup` finds a published manifest's
 * parents here before relays, so a manifest can `extends` an app's own by its id. The standard
 * kind 1 post (`kind1-standard-post`) is here from the start, so any app resolves a child of it.
 */

import type { Envelope } from './envelope';
import { STANDARD_KIND1_POST_ENVELOPE } from './standardPost';

const envelopes = new Map<string, Envelope>([
  [STANDARD_KIND1_POST_ENVELOPE.id, STANDARD_KIND1_POST_ENVELOPE],
]);
const listeners = new Set<() => void>();

/** Registers an envelope under its id (or another reference, e.g. the address it came from) */
export function registerEnvelope(envelope: Envelope, ref: string = envelope.id): void {
  envelopes.set(ref, envelope);
  for (const listener of listeners) listener();
}

/** The envelope registered under this reference */
export const registeredEnvelope = (ref: string): Envelope | undefined => envelopes.get(ref);

/** The registered post types by id, with their names, e.g. to choose one */
export const registeredPostTypes = (): { id: string; name: string }[] => {
  const known = new Map(
    [...envelopes.values()].map((own) => [own.id, own.metadata?.name ?? own.id])
  );
  return [...known].map(([id, name]) => ({ id, name }));
};

/** Called when an envelope is registered; returns the unsubscribe */
export function onEnvelopesChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
