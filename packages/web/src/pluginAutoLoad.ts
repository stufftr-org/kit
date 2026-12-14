/**
 * Loading the field plugins a manifest uses, on demand: fields registered as stubs (each
 * package's `/stub` entry, e.g. `@stufftr/plugin-stars/stub`; the CDN bundle registers all
 * built-in ones) load their `/web` entry by id. A field without a stub must be imported by the app.
 */

import type { NostrPostManifest } from '@stufftr/manifest/types';
import { loadFieldsFor } from '@stufftr/plugins/fields';

/**
 * Loads the field plugins a manifest uses (their web entries, which register them), e.g. before
 * reading form JSON or building its schema when no composer has loaded them yet
 */
export const ensurePluginsForManifest = async (manifest?: NostrPostManifest): Promise<void> => {
  if (!manifest || typeof window === 'undefined') return;
  await loadFieldsFor(manifest);
};
