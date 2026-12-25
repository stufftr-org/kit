/**
 * The repo's 23 manifests (#698) as apps publish with them: the creator's examples, the gig app's,
 * and the packages' built-in ones, each loaded with its parents (another of them, by id or address).
 */
import { CALENDAR_EVENT_ENVELOPE } from '@stufftr/calendar';
import type { Envelope } from '@stufftr/manifest/envelope';
import { builtInPost, loadEnvelope, parentRefs } from '@stufftr/manifest/envelopeLoader';
import { STANDARD_KIND1_POST_ENVELOPE } from '@stufftr/manifest/standardPost';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { MEDIA_POST_ENVELOPE } from '@stufftr/plugin-media';
import { ARTIST_ENVELOPE } from '../../../../examples/gigs/src/lib/artistManifest';
import { EVENT_MEDIA_ENVELOPE } from '../../../../examples/gigs/src/lib/eventMediaManifest';
import { GIG_ENVELOPE } from '../../../../examples/gigs/src/lib/gigManifest';
import { EXAMPLES } from '../../lib/examples';

const all: Envelope[] = [
  ...Object.values(EXAMPLES),
  STANDARD_KIND1_POST_ENVELOPE,
  CALENDAR_EVENT_ENVELOPE,
  ARTIST_ENVELOPE,
  EVENT_MEDIA_ENVELOPE,
  GIG_ENVELOPE,
];

// Parents only: a package's post type the manifests above extend, with no recorded events of its own
const parents: Envelope[] = [MEDIA_POST_ENVELOPE];

const byRef = (ref: string) =>
  [...all, ...parents].find((e) => e.id === ref || ref.endsWith(`:${e.id}`));

/** A manifest's parents, each merged over its own */
const parentsOf = (envelope: Envelope): Envelope[] =>
  parentRefs(envelope).flatMap((ref) => {
    const parent = byRef(ref);
    const merged = parent && loadEnvelope(parent, { parents: parentsOf(parent) }).merged;
    return merged ? [merged] : [];
  });

/** The posts by manifest id */
export const sourcePosts = (): Record<string, NostrPostManifest> =>
  Object.fromEntries(
    all.map((envelope) => [envelope.id, builtInPost(envelope, parentsOf(envelope))])
  );
