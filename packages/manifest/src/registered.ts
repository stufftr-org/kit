/**
 * @stufftr/manifest - Registered manifests, and resolving references to manifests
 *
 * An app registers manifests by id (`registerManifest`), e.g. entity manifests that pickers and
 * venue fields name; a reference is resolved from those, from an inline manifest, or from relays
 * by a published manifest's `30078:` address. A registered envelope's `extends` parents come from
 * the registered ones first, then relays (#698). Installed manifests (#561) will join here.
 */

import { formatAddress, parseAddress } from '@stufftr/core/nostr/address';
import { type Envelope, isEnvelope, MAX_EXTENDS_DEPTH } from './envelope';
import { loadEnvelope, parentRefs } from './envelopeLoader';
import { onEnvelopesChange, registerEnvelope, registeredEnvelope } from './envelopeRegistry';
import { onManifestPartsChange } from './loader';
import { fetchManifestByATag, fetchParentEnvelope } from './lookup';
import { withHints } from './naddrHints';
import type { NostrPostManifest } from './types';

/** Posts by id (registered as posts) and by the `30078:` address they were fetched from */
const posts = new Map<string, NostrPostManifest>();

/** Parents fetched from relays for `extends`, by reference; `null`: not found */
const fetchedParents = new Map<string, Envelope | null>();

/** Posts of envelopes, valid while the registry doesn't change (same object for re-renders) */
let registryVersion = 0;
const loaded = new WeakMap<Envelope, { version: number; post?: NostrPostManifest }>();

const changed = () => {
  registryVersion++;
};
// A package registering its part of the format late, or an envelope registered: load again (#651)
onManifestPartsChange(changed);
onEnvelopesChange(changed);

/** A parent as known so far: registered, fetched, not found (`null`), or not looked up yet */
const knownParent = (ref: string): Envelope | null | undefined =>
  registeredEnvelope(ref) ?? fetchedParents.get(ref);

/**
 * An envelope's parents, each merged over its own, from what's known (in `extends` order);
 * undefined while one hasn't been looked up yet. Parents that weren't found are skipped. `done`:
 * the merged parents of this walk, as several may share one (#787)
 */
function knownParents(
  envelope: Envelope,
  seen: ReadonlySet<string>,
  done: Map<string, Envelope | undefined> = new Map()
): Envelope[] | undefined {
  const parents: Envelope[] = [];
  for (const ref of parentRefs(envelope)) {
    // A cycle, or too deep: left out (the loader of a published one reports it)
    if (seen.has(ref) || seen.size >= MAX_EXTENDS_DEPTH) continue;
    const parent = knownParent(ref);
    if (parent === undefined) return undefined;
    if (parent === null) continue;
    if (!done.has(ref)) {
      const own = knownParents(parent, new Set([...seen, ref]), done);
      if (own === undefined) return undefined;
      done.set(ref, loadEnvelope(parent, { parents: own }).merged);
    }
    const merged = done.get(ref);
    if (merged) parents.push(merged);
  }
  return parents;
}

/** An envelope's post with its parents merged in; undefined while a parent isn't known yet */
function postOf(envelope: Envelope): NostrPostManifest | undefined {
  const cached = loaded.get(envelope);
  if (cached?.version === registryVersion) return cached.post;
  const parents = knownParents(envelope, new Set());
  const post = parents && loadEnvelope(envelope, { parents }).post;
  loaded.set(envelope, { version: registryVersion, post });
  return post;
}

/** Looks up the parents `postOf` is missing: registered ones first, then relays */
async function fetchMissingParents(
  envelope: Envelope,
  relays: string[] | undefined,
  depth = 0,
  walked: Set<string> = new Set()
): Promise<void> {
  if (depth >= MAX_EXTENDS_DEPTH) return;
  for (const ref of parentRefs(envelope)) {
    if (walked.has(ref)) continue;
    walked.add(ref);
    if (knownParent(ref) === undefined) {
      fetchedParents.set(
        ref,
        (await fetchParentEnvelope(ref, relays).catch(() => undefined)) ?? null
      );
      registryVersion++;
    }
    const parent = knownParent(ref);
    if (parent) await fetchMissingParents(parent, relays, depth + 1, walked);
  }
}

export { registeredPostTypes } from './envelopeRegistry';

/** A reference to a manifest: its id, a published manifest's address, or the manifest itself */
export type ManifestReference = string | Envelope | NostrPostManifest;

/**
 * Make a manifest available by its id, e.g. to entity pickers (`entityManifest`), venue fields
 * (`wikiEntity`) and lists' "Add" (`composeLinked`). An envelope is also a parent other manifests
 * can `extends` by that id, published ones too; a post (as `loadEnvelope` gives it) is only found.
 */
export function registerManifest(manifest: Envelope | NostrPostManifest): void {
  if (isEnvelope(manifest)) {
    posts.delete(manifest.id);
    registerEnvelope(manifest);
    return;
  }
  posts.set(manifest.id, manifest);
  registryVersion++;
}

/**
 * How `StrPost` draws a referenced post type: by its id or address (`postType`), or an inline
 * envelope as written (`manifest`). Undefined when it has no body to draw: a flat manifest
 * (fields only), inline or registered by its id (#691, review 6471350205); the caller says so
 */
export function drawnAs(
  ref: ManifestReference | undefined
): { postType: string } | { manifest: Envelope } | undefined {
  if (!ref) return undefined;
  if (typeof ref !== 'string') return isEnvelope(ref) ? { manifest: ref } : undefined;
  const flat = !parseAddress(ref) && posts.has(ref) && !registeredEnvelope(ref);
  return flat ? undefined : { postType: ref };
}

/** The envelope a reference names here: an inline one, or one registered by its id */
const envelopeOf = (ref: ManifestReference): Envelope | undefined =>
  typeof ref === 'string' ? registeredEnvelope(ref) : isEnvelope(ref) ? ref : undefined;

/** An address (also an `naddr1…`) as `kind:pubkey:d`; anything else as it is */
const canonical = (ref: string): string => {
  const parts = parseAddress(ref);
  return parts ? formatAddress(parts) : ref;
};

/**
 * Resolve a manifest reference to its post, if already known: an inline manifest, a registered
 * id, or an address resolved before (see resolveManifestRef). `extends` parents are merged in;
 * while one hasn't been looked up yet, the result is undefined and resolveManifestRef looks it up.
 */
export function getManifest(ref: ManifestReference | undefined): NostrPostManifest | undefined {
  if (!ref) return undefined;
  const post = typeof ref === 'string' ? (posts.get(ref) ?? posts.get(canonical(ref))) : undefined;
  if (post) return post;
  const envelope = envelopeOf(ref);
  if (envelope) return postOf(envelope);
  return typeof ref === 'string' ? undefined : (ref as NostrPostManifest);
}

const pending = new Map<string, Promise<NostrPostManifest | undefined>>();

/**
 * Like getManifest, but also fetches a published manifest from relays
 * when the reference is its address (`30078:<pubkey>:stufftr:<id>`), so any
 * app can use custom entity manifests without registering them in code, and
 * looks up `extends` parents that aren't registered (by address or bare id).
 * Fetched manifests are remembered, so getManifest finds them afterwards.
 */
export async function resolveManifestRef(
  ref: ManifestReference | undefined,
  relays?: string[]
): Promise<NostrPostManifest | undefined> {
  const known = getManifest(ref);
  if (known || !ref) return known;
  const envelope = envelopeOf(ref);
  if (envelope) {
    await fetchMissingParents(envelope, relays);
    return postOf(envelope);
  }
  // A published manifest's address, also as `naddr1…`: cached by its canonical address
  const parts = typeof ref === 'string' ? parseAddress(ref) : undefined;
  if (typeof ref !== 'string' || parts?.kind !== 30078) return undefined;
  const address = formatAddress(parts);
  const from = withHints(ref, relays);
  // Asked with hints: not answered by a request without them, which may not find it
  const key = from === relays ? address : `${address}|${from?.join()}`;
  let request = pending.get(key);
  if (!request) {
    request = fetchManifestByATag(address, from)
      .then((stored) => {
        // Kept under the address only when it is that author's (the address rule, #783)
        if (stored && stored.pubkey === parts.pubkey) {
          posts.set(address, stored.manifest);
          registryVersion++;
        }
        return stored?.manifest;
      })
      .catch(() => undefined)
      .finally(() => pending.delete(key));
    pending.set(key, request);
  }
  return request;
}
