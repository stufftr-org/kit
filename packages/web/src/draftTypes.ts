/** Drafts as posts (`@stufftr/posts/browser`), with their post types and fields loaded for them */

import { isEnvelope } from '@stufftr/manifest/envelope';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { ensurePluginsForManifest } from './pluginAutoLoad';

export { draftOfEvent, draftsFor, followDraftPosts, hasHiddenDrafts } from '@stufftr/posts/browser';

/** The post type of a draft: at its address, written by itself, or its fields as they are */
export async function loadDraftType(
  manifest: string | NostrPostManifest
): Promise<NostrPostManifest | undefined> {
  const { loadManifestAt } = await import('@stufftr/render/byAddress');
  const { loadForRender } = await import('@stufftr/render/load');
  const post =
    typeof manifest === 'string'
      ? (await loadManifestAt(manifest)).post
      : isEnvelope(manifest)
        ? (await loadForRender(manifest)).post
        : manifest;
  await ensurePluginsForManifest(post);
  return post;
}
