/**
 * Loads a manifest with its parents taken from the examples (by id or address) or the registered
 * post types, synchronously:
 * what the creator's panels and the entity pickers read. Parents not among the examples are
 * missing here; `<str-dashboard-composer>` fetches those from relays.
 */

import type { Envelope } from '@stufftr/manifest/envelope';
import { type LoadedEnvelope, loadEnvelope, parentRefs } from '@stufftr/manifest/envelopeLoader';
import { exampleByRef } from './examples';

/** The merged parents of a manifest's `extends`, from the examples (a cycle stops) */
export function exampleParents(raw: unknown, seen: ReadonlySet<string> = new Set()): Envelope[] {
  return parentRefs(raw).flatMap((ref) => {
    const parent = seen.has(ref) ? undefined : exampleByRef(ref);
    if (!parent) return [];
    const merged = loadEnvelope(parent, {
      parents: exampleParents(parent, new Set([...seen, ref])),
    }).merged;
    return merged ? [merged] : [];
  });
}

/** A manifest loaded with its parents from the examples */
export const loadExample = (raw: unknown): LoadedEnvelope =>
  loadEnvelope(raw, { parents: exampleParents(raw) });
