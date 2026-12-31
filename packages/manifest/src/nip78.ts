/**
 * @stufftr/manifest - NIP-78 Manifest Storage
 *
 * Addresses, d-tags and labels of manifests stored
 * as NIP-78 (kind 30078) parameterized replaceable events on Nostr relays.
 *
 * NIP-78 uses kind 30078 which is a "parameterized replaceable event":
 * - The `d` tag differentiates events of the same kind from the same author
 * - Publishing a new event with the same `d` tag replaces the old one
 * - Deleting is done by publishing an empty event with the same `d` tag
 *
 * Convention:
 * - d tag: `stufftr:<manifest-id>` (e.g., "stufftr:restaurant-review-v1")
 * - content: the manifest's JSON, an envelope (`envelopeToEvent`, `eventToEnvelope` of `envelopeNostr`)
 * - Additional tags: `t` tags for discoverability, `name` for display, and the type label
 *   `["L", "stufftr.type"], ["l", "manifest", "stufftr.type"]` (#653): relays list every stufftr
 *   manifest by it (`MANIFEST_TYPE_FILTER`). It isn't part of the manifest's JSON, and readers
 *   don't require it: older events and manifests from other code may lack it.
 *
 * Manifests and posts from before the rename use `nostr-post` instead of `stufftr` (d tag, `t`
 * tag, label namespace). New events get `stufftr`; reading accepts both (#648).
 */

import { parseAddress } from '@stufftr/core/nostr/address';
import type { Envelope } from './envelope';
import type { ManifestIssue } from './loader';
import { getFieldTargets, getManifestAvailableKinds } from './manifestMappings';
import type { NostrPostManifest } from './types';

/** Kind number for NIP-78 application-specific data */
export const NIP78_KIND = 30078;

/** The namespace new manifests and labels are written with */
export const NAMESPACE = 'stufftr';

/** NIP-32 namespace of the label saying what a stufftr event is (`manifest`, or `dashboard` for a page of components: `envelopeToEvent`) */
export const TYPE_LABEL_NAMESPACE = 'stufftr.type';

/** NIP-32 namespace of the label naming the part of a dashboard a post's type is */
export const PART_LABEL_NAMESPACE = 'stufftr.part';

/** The type label's tags, e.g. for `manifest` */
export const typeLabelTags = (type: string): [string, ...string[]][] => [
  ['L', TYPE_LABEL_NAMESPACE],
  ['l', type, TYPE_LABEL_NAMESPACE],
];

/** A relay filter's part listing stufftr manifests by their type label */
export const MANIFEST_TYPE_FILTER = {
  kinds: [NIP78_KIND],
  '#L': [TYPE_LABEL_NAMESPACE],
  '#l': ['manifest'],
};

/** The namespace from before the rename (#648): still read, never written */
export const LEGACY_NAMESPACE = 'nostr-post';

/** Both namespaces, the current one first: for relay filters and parsing */
export const NAMESPACES: readonly string[] = [NAMESPACE, LEGACY_NAMESPACE];

/** Prefix for the `d` tag to namespace our manifests */
export const MANIFEST_D_TAG_PREFIX = `${NAMESPACE}:`;

/** The `d` tag prefixes manifests are read with: the current one and the legacy one */
export const MANIFEST_D_TAG_PREFIXES: readonly string[] = NAMESPACES.map((n) => `${n}:`);

const dTagPrefixOf = (dTag: string): string | undefined =>
  MANIFEST_D_TAG_PREFIXES.find((prefix) => dTag.startsWith(prefix));

/**
 * A manifest stored on a Nostr relay as a NIP-78 event.
 */
export interface StoredManifest {
  /** The deserialized manifest */
  manifest: NostrPostManifest;
  /** Author's public key */
  pubkey: string;
  /** When the manifest was published/updated */
  createdAt: number;
  /** The full `d` tag value (e.g., "stufftr:restaurant-review-v1") */
  dTag: string;
  /** The event ID (if from a signed event) */
  eventId?: string;
  /** What `loadManifest` found wrong in it (`composable` says whether a composer may use it) */
  issues?: readonly ManifestIssue[];
  /** It as written (an envelope), when it was read from one; a `part` as an envelope of its own */
  envelope?: Envelope;
  /** The element of the page at that address it is placed as (`<address>#<element id>`) */
  part?: string | undefined;
}

/**
 * A reference to a manifest stored on Nostr, following NIP-01 `a` tag format
 * for parameterized replaceable events: `<kind>:<pubkey>:<d-tag>`
 */
export interface ManifestRef {
  /** The manifest author's pubkey */
  pubkey: string;
  /** The `d` tag value */
  dTag: string;
}

/**
 * Build the `d` tag value for a manifest.
 *
 * @example
 * buildManifestDTag('restaurant-review-v1')
 * // => 'stufftr:restaurant-review-v1'
 */
export function buildManifestDTag(manifestId: string): string {
  return `${MANIFEST_D_TAG_PREFIX}${manifestId}`;
}

/**
 * Parse a manifest ID from a `d` tag value.
 * Returns undefined if the tag doesn't match our prefix (current or legacy).
 *
 * @example
 * parseManifestDTag('stufftr:restaurant-review-v1')
 * // => 'restaurant-review-v1'
 */
export function parseManifestDTag(dTag: string): string | undefined {
  const prefix = dTagPrefixOf(dTag);
  return prefix === undefined ? undefined : dTag.slice(prefix.length);
}

/**
 * Build an `a` tag value referencing a manifest (NIP-01 parameterized replaceable event ref).
 * Format: `30078:<pubkey>:<d-tag>`
 *
 * @example
 * buildManifestATag('abc123...', 'restaurant-review-v1')
 * // => '30078:abc123...:stufftr:restaurant-review-v1'
 */
export function buildManifestATag(pubkey: string, manifestId: string): string {
  return `${NIP78_KIND}:${pubkey}:${buildManifestDTag(manifestId)}`;
}

/** A manifest reference by id alone, any author's (`fetchManifestByATag`'s key for a bare id) */
const ANY_AUTHOR = `${NIP78_KIND}::`;

/**
 * A manifest reference from an `a` tag value (`parseAddress`: strict), or `30078::<d-tag>`, a
 * bare id's key (`pubkey` empty: any author's); undefined when it isn't a manifest's
 */
export function parseManifestATag(aTagValue: string): ManifestRef | undefined {
  const parts = aTagValue.startsWith(ANY_AUTHOR)
    ? { kind: NIP78_KIND, pubkey: '', d: aTagValue.slice(ANY_AUTHOR.length) }
    : parseAddress(aTagValue);
  if (parts?.kind !== NIP78_KIND) return undefined;
  const { pubkey, d: dTag } = parts;

  if (!dTagPrefixOf(dTag)) return undefined;

  return { pubkey, dTag };
}

// ── Manifest label (NIP-32) ──────────────────────────────────────────

/**
 * The tags saying which manifest an event was made with, by id: `["L", "stufftr"]`,
 * `["l", "<id>", "stufftr"]`. Unlike the `a` tag they don't need a published manifest,
 * and relays can combine them with `#a` (e.g. a venue's reviews of one manifest).
 */
export const manifestLabelTags = (manifestId: string): [string, ...string[]][] => [
  ['L', NAMESPACE],
  ['l', manifestId, NAMESPACE],
];

/** The id of the manifest an event is labelled with, if any */
export const manifestLabelOf = (tags: readonly string[][]): string | undefined =>
  tags.find((t) => t[0] === 'l' && !!t[2] && NAMESPACES.includes(t[2]))?.[1];

/** The part a post's labels name, if any */
export const partLabelOf = (tags: readonly (readonly string[])[]): string | undefined =>
  tags.find((tag) => tag[0] === 'l' && tag[2] === PART_LABEL_NAMESPACE && tag[1])?.[1];

/**
 * The address of the published manifest an event was made with (`a` tag `30078:…:stufftr:<id>`):
 * the one its label names, as a post may link another manifest too, such as a review of one
 */
export const manifestATagOf = (tags: readonly string[][]): string | undefined => {
  const id = manifestLabelOf(tags);
  const linked = tags.flatMap(([name, value = '']) => {
    const dTag = name === 'a' ? parseManifestATag(value)?.dTag : undefined;
    return dTag ? [{ value, id: parseManifestDTag(dTag) }] : [];
  });
  const named = linked.find((link) => link.id === id);
  // A page's part has its own id, and the `a` tag is the page's
  const isOther = id !== undefined && partLabelOf(tags) === undefined;
  return (named ?? (isOther ? undefined : linked[0]))?.value;
};

/** Whether an event names this manifest id, by label or by its `a` tag */
export const eventUsesManifest = (tags: readonly string[][], manifestId: string): boolean => {
  if (manifestLabelOf(tags) === manifestId) return true;
  const address = manifestATagOf(tags);
  const dTag = address ? parseManifestATag(address)?.dTag : undefined;
  return !!dTag && parseManifestDTag(dTag) === manifestId;
};

/** Tags that say nothing about a manifest's fields */
const GENERIC_TAGS = new Set(['L', 'l', 'a', 'e', 'p', 'd', 'client', 'alt']);

/**
 * Whether a manifest found by an event's label (not its exact `a` address) fits the event:
 * it has the event's kind, and when the event has field tags, at least one of them is a
 * tag the manifest maps. Another author's manifest with the same id may be a different one.
 */
export const manifestFitsEvent = (
  manifest: NostrPostManifest,
  event: { kind: number; tags: readonly string[][] }
): boolean => {
  if (!getManifestAvailableKinds(manifest).includes(event.kind)) return false;
  const eventTagNames = new Set(
    event.tags.map(([name = '']) => name).filter((n) => !GENERIC_TAGS.has(n))
  );
  if (eventTagNames.size === 0) return true;
  const mapped = manifest.fields.flatMap((f) =>
    getFieldTargets(f).flatMap((t) => (t.kind === event.kind && t.tagName ? [t.tagName] : []))
  );
  return mapped.some((name) => eventTagNames.has(name));
};
