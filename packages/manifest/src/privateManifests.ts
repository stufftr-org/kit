/**
 * Manifests that aren't published: only a group has them (#868), known here at the address they
 * would have (`registerManifestAt`). A public post made with one doesn't name it.
 */

import { canonicalAddress } from './lookup';
import { splitPostTypeRef } from './postTypeRef';

/** How many keep the manifest at an address, e.g. two groups */
const kept = new Map<string, number>();

/** Marks the manifest at an address as not published; returns what takes the mark back */
export function markPrivateManifest(address: string): () => void {
  const key = canonicalAddress(address);
  kept.set(key, (kept.get(key) ?? 0) + 1);
  let isMarked = true;
  return () => {
    if (!isMarked) return;
    isMarked = false;
    const left = (kept.get(key) ?? 0) - 1;
    if (left > 0) kept.set(key, left);
    else kept.delete(key);
  };
}

/** Whether the manifest at an address, or the one a post type's ref is placed in, isn't published */
export const isPrivateManifest = (ref: string): boolean =>
  kept.has(canonicalAddress(splitPostTypeRef(ref).address));
