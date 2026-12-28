/**
 * @stufftr/plugin-spec - What the spec field offers beside the body (Q40.2 on #560), no DOM:
 *
 * - components changed since the manifest was opened (ADR-0024, Q32 on #698): `stillOutdated`,
 *   the types whose elements the author hasn't changed since (warned about, and asked before
 *   publishing), and `migrated`, a type's registered migration applied to the body;
 * - a post type placed inline as its own manifest (#701, Q36 on #698): `inlineTypeToPublish`,
 *   the manifest to publish and the page naming it once published.
 */

import type { Result } from '@stufftr/core/helpers/result';
import type { Envelope } from '@stufftr/manifest/envelope';
import { buildManifestATag } from '@stufftr/manifest/nip78';
import { partAsManifest, withPartPublished } from '@stufftr/manifest/postTypePart';
import { catalogVersions } from '@stufftr/render/componentVersions';
import {
  migrateComponent,
  type OutdatedComponent,
  unchangedOutdated,
} from '@stufftr/render/outdatedComponents';
import { manifestEvent, manifestToPublish } from '@stufftr/render/publishManifest';
import { registeredCatalog } from '@stufftr/render/registry';

/** The registered contracts' versions */
const versions = () => catalogVersions(registeredCatalog());

/** The outdated types of `opened` still unchanged in `current` */
export const stillOutdated = (opened: unknown, current: unknown): OutdatedComponent[] =>
  opened === undefined ? [] : unchangedOutdated(opened, current, versions());

/** The body with `outdated`'s registered migration applied, or why it couldn't be */
export function migrated(
  manifest: Envelope,
  outdated: OutdatedComponent
): Result<Envelope['body']> {
  const done = migrateComponent(manifest, outdated);
  return done.success ? { success: true, data: done.data.body } : done;
}

/** The inline post type built to publish, and the page once it names it */
export function inlineTypeToPublish(
  manifest: Envelope,
  part: string,
  pubkey: string
): { event: ReturnType<typeof manifestEvent>; manifest: Envelope; page: Envelope } | undefined {
  const own = partAsManifest(manifest, part);
  if (!own.success) return undefined;
  return {
    // As every manifest is published (#560): its components' versions recorded
    event: manifestEvent(own.data, pubkey),
    manifest: manifestToPublish(own.data),
    page: withPartPublished(manifest, part, buildManifestATag(pubkey, own.data.id)),
  };
}
