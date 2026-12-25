/**
 * @stufftr/render/publishManifest - Publishing a manifest (a post type or a page) as its kind-30078
 * event, one path for every editor (#560): the versions of the components it uses recorded
 * (ADR-0024), then `envelopeToEvent` (`d`, labels, `alt`), signed and sent.
 */

import { sameValue } from '@stufftr/core/helpers/json';
import { asError, type Result } from '@stufftr/core/helpers/result';
import type { UnsignedNostrEvent } from '@stufftr/core/nostr/event';
import { NOBODY_PUBKEY } from '@stufftr/core/nostr/event';
import { queryRelays } from '@stufftr/local/quorum';
import type { Envelope } from '@stufftr/manifest/envelope';
import { envelopeToEvent } from '@stufftr/manifest/envelopeNostr';
import { fetchManifestAt } from '@stufftr/manifest/lookup';
import { buildManifestATag, buildManifestDTag, NIP78_KIND } from '@stufftr/manifest/nip78';
import type { PublishOutcome, PublishRequest } from '@stufftr/posts';
import { DEFAULT_RELAYS, type SignedEvent } from '@stufftr/signer';
import { checkManifest } from './checkManifest';
import { catalogVersions, recordComponentVersions, type VersionOf } from './componentVersions';
import { MANIFEST_BODY, type ManifestForm, manifestOf } from './manifestForm';
import { registeredCatalog } from './registry';

/** The manifest as published: the registered components' versions above 1 recorded */
export const manifestToPublish = (
  manifest: Envelope,
  versionOf: VersionOf = catalogVersions(registeredCatalog())
): Envelope => recordComponentVersions(manifest, versionOf);

/** Its unsigned event, as written (keys this version doesn't know are kept) */
export const manifestEvent = (
  manifest: Envelope,
  pubkey: string,
  versionOf?: VersionOf
): UnsignedNostrEvent => envelopeToEvent(manifestToPublish(manifest, versionOf), pubkey);

export interface PublishedManifest {
  event: SignedEvent;
  /** Its address (`30078:<pubkey>:stufftr:<id>`) */
  address: string;
  /** How many relays took it */
  relays: number;
}

/**
 * Signs and publishes the manifest with the page's signer, to `relays` or the signer's; fails when
 * no relay took it (the relays' errors as the message)
 */
export async function publishManifest(
  manifest: Envelope,
  options: { relays?: string[]; versionOf?: VersionOf } = {}
): Promise<Result<PublishedManifest>> {
  try {
    const { getPublicKey, signAndPublish } = await import('@stufftr/signer');
    const pubkey = await getPublicKey();
    const event = manifestEvent(manifest, pubkey, options.versionOf);
    const { signedEvent, publishResults } = await signAndPublish(event, options.relays);
    if (publishResults.success === 0) {
      const errors = publishResults.results.map((r) => r.error).filter(Boolean);
      return { success: false, error: new Error(errors.join(', ') || 'No relay took it') };
    }
    return {
      success: true,
      data: {
        event: signedEvent,
        address: buildManifestATag(signedEvent.pubkey, manifest.id),
        relays: publishResults.success,
      },
    };
  } catch (error) {
    return { success: false, error: asError(error) };
  }
}

/**
 * The manifest form's publisher (`StrPost`'s `publisher`, #560): the post's values as the manifest
 * (`manifestOf`), published as its kind-30078 event; a key whose JSON doesn't parse refuses at its
 * field
 */
export function manifestPublisher(
  form: ManifestForm,
  options: { relays?: string[]; versionOf?: VersionOf } = {}
) {
  const idOf = (name: string) => form.nodes.find((node) => node.name === name)?.id ?? name;
  const publish = async (request: Pick<PublishRequest, 'values'>): Promise<PublishOutcome> => {
    const made = manifestOf(form, request.values);
    if (!made.success) {
      return {
        refused: {
          errors: Object.fromEntries(made.error.map((p) => [idOf(p.name), p.problem])),
        },
      };
    }
    // Checked here, before signing: the field's check may not have finished (#705)
    const checked = await checkManifest(made.data, { resolve: (ref) => fetchManifestAt(ref) });
    const fatal = checked.issues.filter((issue) => issue.severity === 'fatal');
    if (fatal.length > 0) {
      const said = fatal.map((issue) => [issue.detail ?? issue.code, issue.path].filter(Boolean));
      return {
        refused: {
          errors: { [MANIFEST_BODY]: said.map((parts) => parts.join(' at ')).join('; ') },
        },
      };
    }
    const published = await publishManifest(made.data, options);
    return published.success
      ? { events: [published.data.event], afterPublishErrors: [] }
      : { refused: { errors: {}, message: published.error.message } };
  };
  /** Its event, unsigned (Q40 on #560): `manifestEvent`, or the keys whose JSON doesn't parse */
  const unsigned = (
    request: Pick<PublishRequest, 'values'>
  ): { events: { kind: number; tags: string[][]; content: string }[] } | { problems: string[] } => {
    const made = manifestOf(form, request.values);
    if (!made.success) return { problems: made.error.map((p) => `${p.name}: ${p.problem}`) };
    const { kind, tags, content } = manifestEvent(made.data, NOBODY_PUBKEY, options.versionOf);
    return { events: [{ kind, tags: tags as string[][], content }] };
  };
  return Object.assign(publish, { unsigned });
}

/**
 * Someone else's manifest written as the reader's own extension of it (#701): its id, and its
 * author's address in `extends`, so the link to them and their updates stay; what the reader
 * changes is written as changes (`ownChanges`). Publishing a copy would lose both
 */
export const manifestExtension = (manifest: Envelope, author: string): Partial<Envelope> => ({
  ...(manifest.$schema ? { $schema: manifest.$schema } : {}),
  id: manifest.id,
  extends: buildManifestATag(author, manifest.id),
});

/** What Publish of a manifest does for a user: a new one, a replacement, or it can't tell */
export type PublishTarget =
  | { status: 'new' }
  | { status: 'replaces'; event: SignedEvent }
  | { status: 'unknown' };

/**
 * What Publish of a manifest with this id does for `pubkey` (Q40.6 on #560), by the kit's quorum
 * rule (`queryRelays` of `@stufftr/local/quorum`, every relay up to its time limit, as a write
 * builds on it): `replaces` when they published one under its d tag already (the newest such
 * event), `new` when enough relays answered without one, `unknown` when too few answered to tell
 * (#705: a failed read isn't "none found"). Opening a manifest doesn't decide it: the id does
 */
export async function manifestPublishTarget(
  id: string,
  pubkey: string,
  relays: string[] = DEFAULT_RELAYS
): Promise<PublishTarget> {
  const found = await queryRelays(
    [{ kinds: [NIP78_KIND], authors: [pubkey], '#d': [buildManifestDTag(id)] }],
    relays,
    { all: true }
  );
  if (found === null) return { status: 'unknown' };
  const newest = found.reduce<SignedEvent | undefined>(
    (best, event) => (!best || event.created_at > best.created_at ? event : best),
    undefined
  );
  // An empty replacement (an old way of deleting) is no post type to replace
  return newest && newest.content.trim() !== ''
    ? { status: 'replaces', event: newest }
    : { status: 'new' };
}

/**
 * Whether `event` already holds exactly `manifest` as Publish would write it (#701): publishing it
 * again would change nothing but the date
 */
export function samePublished(
  event: { content: string },
  manifest: Envelope,
  versionOf?: VersionOf
): boolean {
  try {
    const written = JSON.parse(manifestEvent(manifest, NOBODY_PUBKEY, versionOf).content);
    return sameValue(JSON.parse(event.content), written);
  } catch {
    return false;
  }
}
