/**
 * @stufftr/manifest - NIP-78 Manifest Storage
 *
 * Utilities for storing and retrieving NostrPostManifest definitions
 * as NIP-78 (kind 30078) parameterized replaceable events on Nostr relays.
 *
 * NIP-78 uses kind 30078 which is a "parameterized replaceable event":
 * - The `d` tag differentiates events of the same kind from the same author
 * - Publishing a new event with the same `d` tag replaces the old one
 * - Deleting is done by publishing an empty event with the same `d` tag
 *
 * Convention:
 * - d tag: `stufftr:<manifest-id>` (e.g., "stufftr:restaurant-review-v1")
 * - content: JSON-serialized NostrPostManifest
 * - Additional tags: `t` tags for discoverability, `name` for display, and the type label
 *   `["L", "stufftr.type"], ["l", "manifest", "stufftr.type"]` (#653): relays list every stufftr
 *   manifest by it (`MANIFEST_TYPE_FILTER`). It isn't part of the manifest's JSON, and readers
 *   don't require it: older events and manifests from other code may lack it.
 *
 * Manifests and posts from before the rename use `nostr-post` instead of `stufftr` (d tag, `t`
 * tag, label namespace). New events get `stufftr`; reading accepts both (#648).
 */

import type { UnsignedNostrEvent } from '@stufftr/core/nostr/event';
import { loadManifestJson, type ManifestIssue } from './loader';
import { getFieldTargets, getManifestAvailableKinds } from './manifestMappings';
import { MANIFEST_FORMAT, type NostrPostManifest } from './types';

/** Kind number for NIP-78 application-specific data */
export const NIP78_KIND = 30078;

/** The namespace new manifests and labels are written with */
export const NAMESPACE = 'stufftr';

/** NIP-32 namespace of the label saying what a stufftr event is (`manifest`, or `dashboard` for a page of components: `envelopeToEvent`) */
export const TYPE_LABEL_NAMESPACE = 'stufftr.type';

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

/**
 * Parse a manifest reference from an `a` tag value.
 * Returns undefined if the tag doesn't match our format.
 */
export function parseManifestATag(aTagValue: string): ManifestRef | undefined {
  const parts = aTagValue.split(':');
  if (parts.length < 3) return undefined;

  const kind = Number.parseInt(parts[0], 10);
  if (kind !== NIP78_KIND) return undefined;

  const pubkey = parts[1];
  // Rejoin remaining parts since d-tag contains ':'
  const dTag = parts.slice(2).join(':');

  if (!dTagPrefixOf(dTag)) return undefined;

  return { pubkey, dTag };
}

/** A manifest as it's published: with `format: 2`, without the rules the loader collected from fields */
export function manifestContent(manifest: NostrPostManifest): NostrPostManifest {
  const { format: _format, rules, ...rest } = manifest;
  const own = rules?.filter((rule) => rule.field === undefined);
  return {
    format: MANIFEST_FORMAT,
    ...rest,
    ...(own?.length ? { rules: own } : {}),
  };
}

/** The `alt` text (NIP-31) of a published manifest: its name and description */
export const manifestAlt = (manifest: NostrPostManifest): string => {
  const name = manifest.metadata?.name ?? manifest.id;
  const about = manifest.metadata?.description;
  const text = `Form for posts (stufftr manifest): ${name}${about ? `. ${about}` : ''}`;
  return text.length > 280 ? `${text.slice(0, 279).trimEnd()}…` : text;
};

/**
 * Serialize a NostrPostManifest into an unsigned kind 30078 event.
 * The event can then be signed and published to relays.
 */
export function manifestToEvent(manifest: NostrPostManifest, pubkey = ''): UnsignedNostrEvent {
  const dTag = buildManifestDTag(manifest.id);
  const aTag = buildManifestATag(pubkey, manifest.id);

  const tags: [string, ...string[]][] = [
    ['d', dTag],
    ['a', aTag],
  ];

  // Add name tag for discoverability
  if (manifest.metadata?.name) {
    tags.push(['name', manifest.metadata.name]);
  }

  // Add topic tags for search/filtering
  if (manifest.metadata?.tags) {
    for (const t of manifest.metadata.tags) {
      tags.push(['t', t]);
    }
  }

  // Always add the namespace's topic tag and the type label
  tags.push(['t', NAMESPACE], ...typeLabelTags('manifest'));
  // NIP-31: what other clients show instead of the JSON (#476)
  tags.push(['alt', manifestAlt(manifest)]);

  return {
    kind: NIP78_KIND,
    created_at: Math.floor(Date.now() / 1000),
    tags,
    content: JSON.stringify(manifestContent(manifest)),
    pubkey,
  };
}

/**
 * Deserialize a kind 30078 event back into a StoredManifest.
 * Returns undefined if the event is not a valid manifest (current or legacy `d` tag).
 */
export function eventToManifest(event: {
  kind: number;
  content: string;
  tags: string[][];
  pubkey: string;
  created_at: number;
  id?: string;
}): StoredManifest | undefined {
  if (event.kind !== NIP78_KIND) return undefined;

  // Find the d tag
  const dTagEntry = event.tags.find((t) => t[0] === 'd');
  if (!dTagEntry?.[1]) return undefined;

  const dTag = dTagEntry[1];
  if (!dTagPrefixOf(dTag)) return undefined;

  // Format 2 only: an older or broken manifest isn't read (#651)
  const { manifest, issues } = loadManifestJson(event.content);
  if (!manifest) return undefined;
  return {
    manifest,
    pubkey: event.pubkey,
    createdAt: event.created_at,
    dTag,
    eventId: event.id,
    issues,
  };
}

/**
 * Create a deletion event for a manifest (publish empty content with same d-tag).
 * Per NIP-78, a replaceable event can be "deleted" by publishing with empty content.
 */
export function manifestDeleteEvent(manifestId: string, pubkey = ''): UnsignedNostrEvent {
  return {
    kind: NIP78_KIND,
    created_at: Math.floor(Date.now() / 1000),
    tags: [['d', buildManifestDTag(manifestId)]],
    content: '',
    pubkey,
  };
}

// ── Manifest label (NIP-32) ──────────────────────────────────────────

/** NIP-32 namespace of the label naming the manifest an event was made with */
export const MANIFEST_LABEL_NAMESPACE = NAMESPACE;

/**
 * The tags saying which manifest an event was made with, by id: `["L", "stufftr"]`,
 * `["l", "<id>", "stufftr"]`. Unlike the `a` tag they don't need a published manifest,
 * and relays can combine them with `#a` (e.g. a venue's reviews of one manifest).
 */
export const manifestLabelTags = (manifestId: string): [string, ...string[]][] => [
  ['L', MANIFEST_LABEL_NAMESPACE],
  ['l', manifestId, MANIFEST_LABEL_NAMESPACE],
];

/** The id of the manifest an event is labelled with, if any */
export const manifestLabelOf = (tags: readonly string[][]): string | undefined =>
  tags.find((t) => t[0] === 'l' && !!t[2] && NAMESPACES.includes(t[2]))?.[1];

/** The address of the published manifest an event links (`a` tag `30078:…:stufftr:<id>`) */
export const manifestATagOf = (tags: readonly string[][]): string | undefined =>
  tags.find((t) => t[0] === 'a' && !!t[1] && !!parseManifestATag(t[1]))?.[1];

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
  const eventTagNames = new Set(event.tags.map((t) => t[0]).filter((n) => !GENERIC_TAGS.has(n)));
  if (eventTagNames.size === 0) return true;
  const mapped = manifest.fields.flatMap((f) =>
    getFieldTargets(f).flatMap((t) => (t.kind === event.kind && t.tagName ? [t.tagName] : []))
  );
  return mapped.some((name) => eventTagNames.has(name));
};
