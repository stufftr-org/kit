/**
 * @stufftr/render - Manifests by address, loaded for rendering (#695, #696): a `StrPost` with
 * `postType` draws that post type, a `StrDashboard` with `src` that page, an event its post type
 * (`loadEventPostType`). Finding them (the app's, else on relays) is `@stufftr/manifest/lookup`'s
 * (#691); here they are only loaded, once per address and relays, failures not kept (#705).
 */

import type { Envelope } from '@stufftr/manifest/envelope';
import { resolveEnvelope } from '@stufftr/manifest/envelopeLoader';
import { manifestOfEvent } from '@stufftr/manifest/envelopeNostr';
import { kindPostType } from '@stufftr/manifest/kindPostTypes';
import {
  authorOf,
  canonicalAddress,
  fetchManifestAt,
  fetchManifestForEvent,
  onRegisteredAtChange,
  parentResolver,
} from '@stufftr/manifest/lookup';
import { MANIFEST_POST } from '@stufftr/manifest/manifestPost';
import { withHints } from '@stufftr/manifest/naddrHints';
import { postTypePart } from '@stufftr/manifest/postTypePart';
import { splitPostTypeRef } from '@stufftr/manifest/postTypeRef';
import { getManifest } from '@stufftr/manifest/registered';
import type { SignedEvent } from '@stufftr/signer';
import { type LoadedRender, loadForRender, RENDER_FORMATS } from './load';
import { postTypeRefOf } from './postAt';

const loading = new Map<string, Promise<LoadedRender>>();

// The app registered another manifest there: it is loaded again
onRegisteredAtChange((address) => {
  for (const key of loading.keys()) if (key.startsWith(address)) loading.delete(key);
});

const failed = (code: string): LoadedRender => ({
  fields: [],
  issues: [{ severity: 'fatal', code, path: '' }],
});

/** The first manifest it extends that wasn't found: what that one gives is left out (#748) */
export const missingParent = (loaded: LoadedRender | undefined): string | undefined =>
  loaded?.issues.find((issue) => issue.code === 'parent-missing')?.detail;

const isFailure = (loaded: LoadedRender): boolean =>
  !loaded.spec ||
  missingParent(loaded) !== undefined ||
  loaded.issues.some((issue) => issue.severity === 'fatal');

/** A manifest as written, loaded with its parents (a bare id the author's first) */
const loadRaw = async (
  raw: Envelope | undefined,
  author: string | undefined,
  relays?: string[]
): Promise<LoadedRender> =>
  raw === undefined
    ? failed('not-found')
    : loadForRender(raw, { resolve: parentResolver(author, relays) });

/** A post type placed inline in a dashboard (#701, Q36): its parents merged, the part taken */
async function loadPart(address: string, part: string, relays?: string[]): Promise<LoadedRender> {
  const raw = await fetchManifestAt(address, relays);
  if (raw === undefined) return failed('not-found');
  const { merged } = await resolveEnvelope(raw, parentResolver(authorOf(address), relays), {
    formats: RENDER_FORMATS,
  });
  if (!merged) return failed('not-found');
  const found = postTypePart(merged, part);
  return found.success ? loadForRender(found.data) : failed(`part-${found.error}`);
}

/** Loads once per key; a failure (not found, relays down) is tried again next time */
function once(key: string, load: () => Promise<LoadedRender>): Promise<LoadedRender> {
  const known = loading.get(key);
  if (known) return known;
  const loaded = load().then(
    (result) => {
      if (isFailure(result)) loading.delete(key);
      return result;
    },
    (error: unknown) => {
      loading.delete(key);
      throw error;
    }
  );
  loading.set(key, loaded);
  return loaded;
}

const keyOf = (address: string, relays?: string[]) =>
  relays?.length ? `${address}|${[...relays].sort().join(',')}` : address;

/**
 * A manifest by address, loaded for rendering. `<address>#<element id>` is the `StrPost`
 * element of the dashboard there, as a post type (`postTypePart`); an id that isn't a `StrPost`
 * gives the issue `part-not-a-post`, one that isn't there `part-not-found`
 */
export function loadManifestAt(address: string, relays?: string[]): Promise<LoadedRender> {
  const { address: whole, part } = splitPostTypeRef(address);
  const at = canonicalAddress(whole);
  // An `naddr1…`'s relay hints: where it and its parents are read too (#705)
  const from = withHints(whole, relays);
  return once(keyOf(part ? `${at}#${part}` : at, from), () =>
    part
      ? loadPart(at, part, from)
      : fetchManifestAt(at, from).then((raw) => loadRaw(raw, authorOf(at), from))
  );
}

/** An event's post type, loaded; `missing`: the one it names wasn't found, its kind's instead */
export interface EventPostType {
  loaded: LoadedRender;
  /** What it was loaded from: an address, the app's id, or the kind's post type */
  ref: string;
  /** The post type the event names, when it wasn't found (or doesn't fit the event) */
  missing?: string;
}

/**
 * The post type an event is drawn with (the event rule of `fetchManifestForEvent`): the one its
 * `a` tag names; else by its manifest label, the app's, then another author's that fits its tags;
 * else, and for an event naming none, its kind's (`kindPostType`), with `missing` saying which
 * wasn't found (#691): a post is always drawn, never just an error
 */
export async function loadEventPostType(
  event: Pick<SignedEvent, 'kind' | 'pubkey' | 'tags'> & { content?: string },
  relays?: string[]
): Promise<EventPostType> {
  // A manifest's own event, which may name itself as its post type
  if (manifestOfEvent({ content: '', ...event })) {
    return { loaded: await loadManifestAt(MANIFEST_POST.id), ref: MANIFEST_POST.id };
  }
  const named = postTypeRefOf(event);
  const byKind = async (missing?: string): Promise<EventPostType> => {
    const ref = kindPostType(event.kind).id;
    const loaded = await loadManifestAt(ref, relays);
    return { loaded, ref, ...(missing ? { missing } : {}) };
  };
  if (!named) return byKind();
  const found = await fetchManifestForEvent(event, {
    relays,
    registered: (id) => getManifest(id),
  }).catch(() => undefined);
  if (!found) return byKind(named);
  const { envelope, ref } = found;
  const loaded = envelope
    ? await once(keyOf(ref, relays), () => loadRaw(envelope, found.pubkey, relays))
    : await loadManifestAt(ref, relays);
  if (isFailure(loaded)) return byKind(named);
  return { loaded, ref };
}
