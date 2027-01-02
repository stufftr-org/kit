/**
 * The manifests published from the account of stufftr (#1134), as events for
 * `scripts/publishEvents.mjs`. The files in the repo stay the source: here a reference to another
 * manifest of the list gets the address it is published under.
 */

import '../lib/kit';
import { ARTICLE_ENVELOPE } from '@stufftr/article';
import { CALENDAR_EVENT_ENVELOPE } from '@stufftr/calendar';
import type { UnsignedNostrEvent } from '@stufftr/core/nostr/event';
import { decodeProfile } from '@stufftr/core/nostr/nip19';
import type { Envelope } from '@stufftr/manifest/envelope';
import { MANIFEST_POST } from '@stufftr/manifest/manifestPost';
import { buildManifestATag, parseManifestATag } from '@stufftr/manifest/nip78';
import { STANDARD_KIND1_POST_ENVELOPE } from '@stufftr/manifest/standardPost';
import { MEDIA_POST_ENVELOPE } from '@stufftr/plugin-media';
import { checkManifest } from '@stufftr/render/checkManifest';
import { manifestEvent } from '@stufftr/render/publishManifest';
import { STANDARD_WIKI_ENVELOPE } from '@stufftr/wiki';
import { ARTIST_ENVELOPE } from '../../../examples/gigs/src/lib/artistManifest';
import { EVENT_MEDIA_ENVELOPE } from '../../../examples/gigs/src/lib/eventMediaManifest';
import { GIG_ENVELOPE } from '../../../examples/gigs/src/lib/gigManifest';
import support from '../../../examples/support/support-v1.json';
import review from '../lib/manifests/reviewV1.json';
import venueEntity from '../lib/manifests/venueEntityV1.json';
import venueReview from '../lib/manifests/venueReviewV1.json';

export const PUBLISHED: readonly Envelope[] = [
  // For others to extend
  STANDARD_KIND1_POST_ENVELOPE,
  ARTICLE_ENVELOPE,
  CALENDAR_EVENT_ENVELOPE,
  MEDIA_POST_ENVELOPE,
  STANDARD_WIKI_ENVELOPE,
  MANIFEST_POST,
  review as Envelope,
  // Venues, gigs, support pages
  venueEntity as Envelope,
  venueReview as Envelope,
  GIG_ENVELOPE,
  ARTIST_ENVELOPE,
  EVENT_MEDIA_ENVELOPE,
  support as Envelope,
];

/** Where a manifest names one other manifest; lists of posts (`manifests`) name ids */
const REFERENCES = new Set(['extends', 'manifest', 'entityManifest', 'wikiEntity', 'postType']);

/** The manifest with its references to the list's manifests as addresses of `pubkey` */
export function withAddresses(manifest: Envelope, pubkey: string): Envelope {
  const ours = PUBLISHED.map(({ id }) => ({ id, address: buildManifestATag(pubkey, id) }));
  const addressOf = (ref: string): string => {
    const dTag = parseManifestATag(ref)?.dTag;
    const same = ({ id, address }: (typeof ours)[number]) =>
      id === ref || (dTag !== undefined && parseManifestATag(address)?.dTag === dTag);
    return ours.find(same)?.address ?? ref;
  };
  return JSON.parse(
    JSON.stringify(manifest, (key, value) =>
      REFERENCES.has(key) && typeof value === 'string' ? addressOf(value) : value
    )
  );
}

/**
 * Their events, unsigned, by id, for `account` (npub or hex); fails when one isn't a manifest the
 * kit draws
 */
export async function publishedEvents(
  account: string
): Promise<Record<string, UnsignedNostrEvent>> {
  const pubkey = decodeProfile(account)?.pubkey ?? account;
  if (!/^[0-9a-f]{64}$/.test(pubkey)) throw new Error('the account is no npub or hex public key');
  const manifests = PUBLISHED.map((manifest) => withAddresses(manifest, pubkey));
  const byAddress = new Map(manifests.map((m) => [buildManifestATag(pubkey, m.id), m]));
  const events: Record<string, UnsignedNostrEvent> = {};
  for (const manifest of manifests) {
    const { issues } = await checkManifest(manifest, {
      resolve: async (ref) => byAddress.get(ref),
    });
    const wrong = issues.filter(({ severity }) => severity !== 'warning');
    if (wrong.length > 0) throw new Error(`${manifest.id}: ${JSON.stringify(wrong)}`);
    events[manifest.id] = manifestEvent(manifest, pubkey);
  }
  return events;
}
