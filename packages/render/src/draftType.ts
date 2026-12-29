/** The post type of a draft, with its fields' plugins loaded (`LoadDraftType` of `@stufftr/posts`) */

import { isEnvelope } from '@stufftr/manifest/envelope';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { loadFieldsFor } from '@stufftr/plugins/fields';
import { loadManifestAt } from './byAddress';
import { loadForRender } from './load';

/** At its address, written by itself, or its fields as they are */
export async function loadDraftType(
  manifest: string | NostrPostManifest
): Promise<NostrPostManifest | undefined> {
  const { post } =
    typeof manifest === 'string'
      ? await loadManifestAt(manifest)
      : isEnvelope(manifest)
        ? await loadForRender(manifest)
        : { post: manifest };
  if (post) await loadFieldsFor(post);
  return post;
}
