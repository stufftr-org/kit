/**
 * @stufftr/render/persist - What of a manifest's state is kept between visits (`persist`, #713),
 * and under which name; keeping it is `keepState` of `@stufftr/local`
 */

import { formatAddress, parseAddress } from '@stufftr/core/nostr/address';
import { persistProblem, REFUSED_PERSIST_TARGETS } from '@stufftr/manifest/envelopePersist';
import { bareRefAuthor, isRegisteredRef } from '@stufftr/manifest/lookup';

/**
 * The manifest's `persist` with the app's over it (the app overrides, as with `hideParts`): an
 * entry replaces the manifest's, `null` takes it out. The app's own targets are allowed, not
 * `nostr`; its pointers are checked as the manifest's are (not `/host`, not a post's fields)
 */
export function mergePersist(
  manifest: Readonly<Record<string, string>> = {},
  app: Readonly<Record<string, string | null>> = {}
): Record<string, string> {
  const merged: Record<string, string> = { ...manifest };
  for (const [pointer, target] of Object.entries(app)) {
    if (target === null) delete merged[pointer];
    else if (
      persistProblem(pointer, 'device') === undefined &&
      !REFUSED_PERSIST_TARGETS.includes(target)
    ) {
      merged[pointer] = target;
    }
  }
  return merged;
}

/**
 * The key a page's values (and the reader's choices where they go) are kept under: its address
 * (`src`, author and d tag); a bare id the app registered, or the id of a manifest the app set
 * inline, as it is; a bare id found on relays with its author (`<pubkey>:<id>`), since anyone may
 * publish a manifest with any id (review on #705); undefined when nothing names it
 */
export function keptPageKey(src: string | undefined, id: string | undefined): string | undefined {
  if (!src) return id;
  const parts = parseAddress(src);
  if (parts?.d) return formatAddress(parts);
  if (isRegisteredRef(src)) return id;
  const author = bareRefAuthor(src);
  return author && id ? `${author}:${id}` : undefined;
}
