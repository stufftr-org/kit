import { newestFirst } from '@stufftr/core/helpers/compare';
import { decodeNaddr } from '@stufftr/core/nostr/nip19';
import { dTagOf } from '@stufftr/core/nostr/tags';
import { fetchEvents } from '@stufftr/signer';
import type { Envelope } from './envelope';
import { resolveEnvelope } from './envelopeLoader';
import { eventToEnvelope } from './envelopeNostr';
import { onEnvelopesChange, registeredEnvelope } from './envelopeRegistry';
import { onManifestPartsChange } from './loader';
import { isBareRef } from './manifestRefs';
import { withHints } from './naddrHints';
import type { StoredManifest } from './nip78';
import {
  MANIFEST_D_TAG_PREFIX,
  manifestATagOf,
  manifestFitsEvent,
  manifestLabelOf,
  NIP78_KIND,
  parseManifestATag,
  parseManifestDTag,
} from './nip78';
import { postTypePart } from './postTypePart';
import { splitPostTypeRef, withPartOf } from './postTypeRef';
import type { NostrPostManifest } from './types';

/**
 * The one manifest finder (#691): manifests the app registers (by id, `registerEnvelope`, or at an
 * address, `registerManifestAt`), else published ones on relays. Two rules:
 * - an address (`fetchManifestAt`): that author's manifest at that d tag, an old
 *   `nostr-post:<id>` read as `stufftr:<id>` (ADR-0018); a bare id is the app's, else any author's;
 * - an event (`fetchManifestForEvent`): the manifest its `a` tag names; else, by its manifest
 *   label's id, the app's, then another author's, only when it fits the event's tags.
 * A parent named by a bare id in `extends` is the child's author's first (`parentResolver`).
 * Post types found are cached as their headless post (`fetchManifestByATag`; successes only,
 * concurrent fetches deduped).
 */
const manifestCache = new Map<string, StoredManifest>();
const inflight = new Map<string, Promise<StoredManifest | undefined>>();
/** Manifests the app registered at an address (or a ref of its own), by `canonicalAddress` */
const atAddress = new Map<string, unknown>();
const atAddressListeners = new Set<(address: string) => void>();

// A package registering its part of the format late: manifests are loaded again (#651)
onManifestPartsChange(() => manifestCache.clear());
// An app registering a parent: manifests resolved without it are resolved again
onEnvelopesChange(() => manifestCache.clear());

/**
 * An address as `30078:<pubkey>:stufftr:<id>`: an `naddr1…` decoded, an old `nostr-post:<id>` d
 * tag read as `stufftr:<id>`; a bare id or another ref as it is
 */
export function canonicalAddress(address: string): string {
  const plain = address.startsWith('naddr1') ? (decodeNaddr(address) ?? address) : address;
  const ref = parseManifestATag(plain);
  const id = ref?.pubkey ? parseManifestDTag(ref.dTag) : undefined;
  return ref && id !== undefined
    ? `${NIP78_KIND}:${ref.pubkey}:${MANIFEST_D_TAG_PREFIX}${id}`
    : plain;
}

/**
 * Makes a manifest (an envelope as written) known at an address, or at a ref of the app's own,
 * before relays are asked; returns its removal
 */
export function registerManifestAt(address: string, manifest: unknown): () => void {
  const key = canonicalAddress(address);
  atAddress.set(key, manifest);
  forgetCached(key);
  for (const listener of atAddressListeners) listener(key);
  return () => {
    if (atAddress.get(key) !== manifest) return;
    atAddress.delete(key);
    forgetCached(key);
    for (const listener of atAddressListeners) listener(key);
  };
}

/** Refs asked for as a parent: registering one changes the manifests that extend it */
const askedAsParent = new Set<string>();

/**
 * What a manifest registered at `key` makes stale: everything when something extends it (asked
 * for as a parent), else only its own entries; a live editor registering on each change doesn't
 * empty the cache of the page's other posts (#705 review)
 */
function forgetCached(key: string): void {
  if (askedAsParent.has(key)) {
    manifestCache.clear();
    return;
  }
  forgetAt(key);
  forgetAt(toATag(key));
}

/** Forgets what is cached for an address, with the post types placed inline there */
function forgetAt(aTag: string): void {
  for (const key of manifestCache.keys())
    if (splitPostTypeRef(key).address === aTag) manifestCache.delete(key);
}

/** Called with the address whose registered manifest changed; returns the unsubscribe */
export function onRegisteredAtChange(listener: (address: string) => void): () => void {
  atAddressListeners.add(listener);
  return () => atAddressListeners.delete(listener);
}

/** The app's manifest for a ref: at that address, else by that id */
const registeredAt = (ref: string): Envelope | undefined =>
  (atAddress.get(canonicalAddress(ref)) as Envelope | undefined) ?? registeredEnvelope(ref);

/** Whether the app made a manifest known under `ref` (`registerManifestAt`, `registerManifest`) */
export const isRegisteredRef = (ref: string): boolean => registeredAt(ref) !== undefined;

// Module state: who the manifest of a bare id was found by on relays (review on #705)
const bareAuthors = new Map<string, string>();

/**
 * The author whose manifest a bare id was found by on relays (any author's: the id is theirs to
 * choose); undefined when the app registered it, or it wasn't fetched
 */
export const bareRefAuthor = (ref: string): string | undefined =>
  bareAuthors.get(canonicalAddress(ref));

/**
 * Normalize a manifest reference to a full a-tag (an `naddr1…` too), its `#<element id>` kept.
 * Bare IDs become `30078::<dTag>`.
 */
function toATag(ref: string): string {
  const { address, part } = splitPostTypeRef(ref);
  const decoded = address.startsWith('naddr1') ? (decodeNaddr(address) ?? address) : address;
  const plain = part ? `${decoded}#${part}` : decoded;
  return plain.startsWith(`${NIP78_KIND}:`)
    ? plain
    : `${NIP78_KIND}::${MANIFEST_D_TAG_PREFIX}${plain}`;
}

/** Get a manifest from the cache (if present) by an `a` tag or key. */
export function getCachedManifest(aTag: string): StoredManifest | undefined {
  return manifestCache.get(aTag);
}

/** Clear cache for a specific aTag or the whole cache if no key provided. */
export function clearManifestCache(aTag?: string): void {
  if (!aTag) {
    manifestCache.clear();
    return;
  }
  const normalizedATag = toATag(aTag);
  const stored = manifestCache.get(normalizedATag);
  if (stored) {
    forgetAt(`${NIP78_KIND}:${stored.pubkey}:${stored.dTag}`);
    forgetAt(`${NIP78_KIND}::${stored.dTag}`);
  }
  forgetAt(normalizedATag);
}

/** A published envelope as found, before its parents are resolved */
interface FoundEnvelope {
  envelope: Envelope;
  pubkey: string;
  createdAt: number;
  dTag: string;
  eventId?: string;
}

interface ManifestEvent {
  kind: number;
  content: string;
  tags: string[][];
  pubkey: string;
  created_at: number;
  id?: string;
}

/**
 * The newest event that is an envelope: an older-format one (a `nostr-post:` event kept for old
 * sites, ADR-0018) doesn't hide a readable one
 */
function newestEnvelope(events: ManifestEvent[]): FoundEnvelope | undefined {
  for (const event of [...events].sort(newestFirst)) {
    const dTag = dTagOf(event);
    const envelope = event.kind === NIP78_KIND && dTag ? eventToEnvelope(event) : undefined;
    if (envelope && dTag) {
      return {
        envelope,
        pubkey: event.pubkey,
        createdAt: event.created_at,
        dTag,
        eventId: event.id,
      };
    }
  }
  return undefined;
}

/**
 * The d-tag to ask relays for: always `stufftr:<id>` (#651, ADR-0018). An old link naming
 * `nostr-post:<id>` finds the converted manifest by the same author and id; the old event, in an
 * older format for old sites, is never asked for.
 */
const dTagsOf = (dTag: string): string[] => {
  const id = parseManifestDTag(dTag);
  return id === undefined ? [dTag] : [`${MANIFEST_D_TAG_PREFIX}${id}`];
};

/** One envelope by `a` tag, by its author, else (with `fallbackToD`) by any author */
async function fetchEnvelope(
  aTag: string,
  relays: string[] | undefined,
  fallbackToD: boolean
): Promise<FoundEnvelope | undefined> {
  const ref = parseManifestATag(aTag);
  const known = ref?.pubkey ? atAddress.get(canonicalAddress(aTag)) : undefined;
  if (known && ref)
    return { envelope: known as Envelope, pubkey: ref.pubkey, createdAt: 0, dTag: ref.dTag };
  try {
    if (ref?.pubkey) {
      let first: FoundEnvelope | undefined;
      const events = await fetchEvents(
        { kinds: [NIP78_KIND], authors: [ref.pubkey], '#d': dTagsOf(ref.dTag) },
        relays,
        {
          // A newer version from a slower relay: the next request reads it (#783)
          onUpdate: (all) => {
            const newest = newestEnvelope(all);
            if (first && newest && newest.createdAt > first.createdAt) {
              first = newest;
              clearManifestCache(aTag);
            }
          },
        }
      );
      first = newestEnvelope(events);
      if (first) return first;
    }
    if (fallbackToD && ref?.dTag) {
      const events = await fetchEvents(
        { kinds: [NIP78_KIND], '#d': dTagsOf(ref.dTag), limit: 10 },
        relays
      );
      return newestEnvelope(events);
    }
  } catch {
    // swallow errors - caller handles undefined
  }
  return undefined;
}

/**
 * A parent by reference: one the app registered under it, else from relays. A bare id is tried at
 * the child's author first, then any author's (with a warning: it may not be the parent the child
 * was written for, #651)
 */
async function fetchParent(
  ref: string,
  childAuthor: string,
  relays: string[] | undefined,
  fallbackToD: boolean
): Promise<Envelope | undefined> {
  askedAsParent.add(canonicalAddress(ref));
  const registered = registeredAt(ref);
  if (registered) return registered;
  if (!isBareRef(ref))
    return (await fetchEnvelope(toATag(ref), withHints(ref, relays), fallbackToD))?.envelope;
  const own = `${NIP78_KIND}:${childAuthor}:${MANIFEST_D_TAG_PREFIX}${ref}`;
  const byAuthor = childAuthor ? await fetchEnvelope(own, relays, false) : undefined;
  if (byAuthor || !fallbackToD) return byAuthor?.envelope;
  const other = await fetchEnvelope(toATag(ref), relays, true);
  if (other) bareAuthors.set(canonicalAddress(ref), other.pubkey);
  if (other) {
    console.warn(
      `[stufftr] Manifest "${ref}" is a bare id: found by ${other.pubkey}, ` +
        "not by the extending manifest's author. Name it by its 30078: address to pin it."
    );
  }
  return other?.envelope;
}

/**
 * A parent named in `extends`, as an envelope (its own parents not resolved): one the app
 * registered, else published, by its address or a bare id (any author's)
 */
export const fetchParentEnvelope = (
  ref: string,
  relays?: string[]
): Promise<Envelope | undefined> => fetchParent(ref, '', relays, true);

/**
 * The parents of a manifest by `childAuthor` (`resolveEnvelope`'s resolve): a bare id is its
 * extending manifest's author's first (`childAuthor`, or deeper in a chain the author
 * `resolveEnvelope` passes), then any author's (#705)
 */
export const parentResolver =
  (childAuthor: string | undefined, relays?: string[]) =>
  (ref: string, author?: string): Promise<Envelope | undefined> =>
    fetchParent(ref, author ?? childAuthor ?? '', relays, true);

/**
 * A manifest by address (the address rule), as written (its parents not resolved): the app's
 * (`registerManifestAt`, `registerEnvelope`), else that author's newest at that d tag on relays
 * (`naddr1…`, on its relay hints too, and an old `nostr-post:` d tag read as its `stufftr:`
 * address). A bare id is the
 * app's, else any author's (#698)
 */
export async function fetchManifestAt(
  address: string,
  relays?: string[]
): Promise<Envelope | undefined> {
  const key = canonicalAddress(address);
  const known = registeredAt(key);
  if (known) return known;
  if (isBareRef(key)) return fetchParent(key, '', relays, true);
  return (await fetchEnvelope(key, withHints(address, relays), false))?.envelope;
}

/** The author an address names (`30078:<pubkey>:…`), for its parents */
export const authorOf = (address: string): string | undefined =>
  parseManifestATag(canonicalAddress(address))?.pubkey || undefined;

/**
 * A found envelope with its parents resolved, as its post, or that of the `StrPost` element `part`
 * of the page it is (`postTypePart`); undefined when it has none
 */
async function resolveFound(
  found: FoundEnvelope,
  relays: string[] | undefined,
  fallbackToD: boolean,
  part?: string
): Promise<StoredManifest | undefined> {
  const resolve = (ref: string, author?: string) =>
    fetchParent(ref, author ?? found.pubkey, relays, fallbackToD);
  const whole = await resolveEnvelope(found.envelope, resolve);
  const placed = part && whole.merged ? postTypePart(whole.merged, part) : undefined;
  if (part && !placed?.success) return undefined;
  const loaded = placed?.success ? await resolveEnvelope(placed.data, resolve) : whole;
  if (!loaded.post) return undefined;
  const placedAs = placed?.success ? { envelope: placed.data, part } : {};
  return { ...found, ...placedAs, manifest: loaded.post, issues: loaded.issues };
}

const addressOfStored = ({ pubkey, dTag, part }: StoredManifest): string =>
  `${NIP78_KIND}:${pubkey}:${dTag}${part ? `#${part}` : ''}`;

async function doFetchManifest(
  aTag: string,
  relays: string[] | undefined,
  fallbackToD: boolean,
  parentsFallBack: boolean
): Promise<StoredManifest | undefined> {
  const { address, part } = splitPostTypeRef(aTag);
  const found = await fetchEnvelope(address, relays, fallbackToD);
  const stored = found && (await resolveFound(found, relays, parentsFallBack, part));
  if (!stored) return undefined;
  // Found at another author by its d tag (`fallbackToD`): not what this author's address holds,
  // so the address rule (no fallback) doesn't read it from the cache (#705 review)
  const asked = parseManifestATag(address)?.pubkey;
  if (!asked || asked === stored.pubkey) manifestCache.set(aTag, stored);
  manifestCache.set(addressOfStored(stored), stored);
  return stored;
}

/**
 * Fetch a post type by its NIP-78 `a` tag (or bare id): its envelope with its `extends` resolved,
 * as its headless post. `<address>#<element id>` is the post type a page there places inline
 * (`postTypePart`). Undefined when none is found or the envelope has no `StrPost`.
 *
 * Results are cached; concurrent requests for the same `aTag` are deduped. A cycle in `extends`
 * is a fatal issue of the loader (no post).
 *
 * `extends` accepts a full NIP-78 address (`"30078:<pubkey>:stufftr:<id>"`) or a bare id, looked
 * up by the extending envelope's author first.
 *
 * `fallbackToD`: when the author has none, any author's manifest at that d tag. Default: only for
 * a bare id; an address gives its author's manifest or none (the address rule, #783). Its bare
 * parent ids fall back unless `fallbackToD` is false
 */
export async function fetchManifestByATag(
  aTag: string,
  relays?: string[],
  fallbackToD?: boolean
): Promise<StoredManifest | undefined> {
  const key = toATag(aTag);
  const cached = manifestCache.get(key);
  if (cached) return cached;
  const fallback = fallbackToD ?? !parseManifestATag(key)?.pubkey;
  const parentsFallBack = fallbackToD ?? true;
  const from = withHints(aTag, relays);
  // Asked with hints: not answered by a request without them, which may not find it; nor is a
  // request without the fallback answered by one with it (another author's manifest)
  const asking = [key, fallback, parentsFallBack, ...(from === relays ? [] : [from?.join()])].join(
    '|'
  );
  const existing = inflight.get(asking);
  if (existing) return existing;
  const promise = doFetchManifest(key, from, fallback, parentsFallBack);
  inflight.set(asking, promise);
  try {
    return await promise;
  } finally {
    inflight.delete(asking);
  }
}

/** Batch fetch many aTags in parallel (shares cache/inflight). */
export async function fetchManifestsByATags(
  aTags: string[],
  relays?: string[],
  fallbackToD?: boolean
): Promise<Map<string, StoredManifest | undefined>> {
  const results = new Map<string, StoredManifest | undefined>();
  await Promise.all(
    aTags.map(async (aTag) => {
      const stored = await fetchManifestByATag(aTag, relays, fallbackToD);
      results.set(aTag, stored);
    })
  );
  return results;
}

/** How a manifest was found for an event, from the most to the least certain */
export type ManifestSource = 'address' | 'registered' | 'other';

export interface EventManifest {
  manifest: NostrPostManifest;
  source: ManifestSource;
  /** Who published the manifest, when it came from relays */
  pubkey?: string;
  /** Where it was found: its address (`30078:<pubkey>:stufftr:<id>`), or the app's id */
  ref: string;
  /** It as written, when it came from relays (its parents not resolved) */
  envelope?: Envelope;
}

/**
 * The manifest to show an event with: the published manifest its `a` tag names; else by
 * the id of its manifest label (or of that `a` tag): one the app registered (`registered`),
 * then any author's. Those may differ from the one the event was made with, so they're
 * used only when they fit its tags.
 * Extends are resolved; undefined when nothing fits.
 */
export async function fetchManifestForEvent(
  event: { kind: number; pubkey: string; tags: string[][] },
  options: {
    relays?: string[];
    registered?: (manifestId: string) => NostrPostManifest | undefined;
  } = {}
): Promise<EventManifest | undefined> {
  const { relays, registered } = options;
  const address = manifestATagOf(event.tags);
  if (address) {
    // With the part of a page its labels name, a post type placed inline there
    const exact = await fetchManifestByATag(withPartOf(address, event.tags), relays, false);
    if (exact) return { ...foundAt(exact), source: 'address' };
  }
  const addressDTag = address ? parseManifestATag(address)?.dTag : undefined;
  const id = manifestLabelOf(event.tags) ?? (addressDTag && parseManifestDTag(addressDTag));
  if (!id) return undefined;
  const fits = (manifest: NostrPostManifest | undefined) =>
    !!manifest && manifestFitsEvent(manifest, event);

  const known = registered?.(id) ?? (await registeredPost(id));
  if (known && fits(known)) return { manifest: known, source: 'registered', ref: id };
  const other = await fetchManifestByATag(id, relays, true);
  if (other && fits(other.manifest)) return { ...foundAt(other), source: 'other' };
  return undefined;
}

/** The app's manifest by id (`registerManifestAt`, `registerEnvelope`), as its post */
async function registeredPost(id: string): Promise<NostrPostManifest | undefined> {
  const envelope = registeredAt(id);
  if (!envelope) return undefined;
  return (await resolveEnvelope(envelope, parentResolver(undefined)).catch(() => undefined))?.post;
}

/** A manifest found on relays, with where it was found */
const foundAt = (stored: StoredManifest) => ({
  manifest: stored.manifest,
  pubkey: stored.pubkey,
  ref: canonicalAddress(addressOfStored(stored)),
  ...(stored.envelope ? { envelope: stored.envelope } : {}),
});

export { manifestCache as _manifestCache };
