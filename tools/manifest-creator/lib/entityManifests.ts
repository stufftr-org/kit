import type { NostrPostManifest } from '@stufftr/manifest/types';
import { loadExample } from './exampleLoad';
import { EXAMPLES } from './examples';

let examplesRegistered = false;

/**
 * Register the examples' posts so entity pickers can scope searches and open a composer for
 * "+ Create" by their `entityManifest` id, and lists' "Add" (`composeLinked`) finds a post type
 * by id. Examples are registered once; `current` (the post being edited, if it's a wiki page's)
 * on every call, so edits stay in effect after switching to another one.
 */
export async function registerEntityManifests(current?: NostrPostManifest): Promise<void> {
  const { registerManifest } = await import('@stufftr/manifest/registered');
  if (!examplesRegistered) {
    examplesRegistered = true;
    for (const example of Object.values(EXAMPLES)) {
      const { post } = loadExample(example);
      if (post) registerManifest(post);
    }
  }
  if (current && 'wikiConfig' in current) registerManifest(current);
}
