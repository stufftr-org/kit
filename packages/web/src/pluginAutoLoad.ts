import type { NostrPostManifest } from '@stufftr/manifest/types';
import { pluginRegistry, setPluginLoader } from '@stufftr/plugins/registry';

const builtInPluginLoaders: Record<string, () => Promise<unknown>> = {
  identifier: () => import('@stufftr/plugin-identifier/web'),
  stars: () => import('@stufftr/plugin-stars/web'),
  geo: () => import('@stufftr/plugin-geo/web'),
  date: () => import('@stufftr/plugin-date/web'),
  profile: () => import('@stufftr/plugin-profile/web'),
  venue: () => import('@stufftr/plugin-venue/web'),
  media: () => import('@stufftr/plugin-media/web'),
  reference: () => import('@stufftr/plugin-reference/web'),
  markdown: () => import('@stufftr/plugin-markdown/web'),
  hashtag: () => import('@stufftr/plugin-hashtag/web'),
  list: () => import('@stufftr/list/web'),
  qr: () => import('@stufftr/plugin-qr/web'),
  links: () => import('@stufftr/plugin-links/web'),
  payment: () => import('@stufftr/plugin-payment/web'),
};

const pendingPluginLoads = new Map<string, Promise<unknown>>();

const ensurePluginLoaded = async (pluginId: string) => {
  // A plugin registered from its main entry only (e.g. an app imported a helper from it)
  // has no input yet: its web entry still has to load
  const registered = pluginRegistry.get(pluginId);
  if (registered && (registered.inputTagName || !builtInPluginLoaders[pluginId])) return;

  const existing = pendingPluginLoads.get(pluginId);
  if (existing) {
    await existing;
    return;
  }

  const loader = builtInPluginLoaders[pluginId];
  if (!loader || typeof window === 'undefined') return;

  const pending = loader().finally(() => {
    pendingPluginLoads.delete(pluginId);
  });

  pendingPluginLoads.set(pluginId, pending);
  await pending;
};

/**
 * Loads the field plugins a manifest uses (their web entries, which register them), e.g. before
 * reading form JSON or building its schema when no composer has loaded them yet
 */
export const ensurePluginsForManifest = async (manifest?: NostrPostManifest) => {
  if (!manifest || typeof window === 'undefined') return;

  const pluginIds = Array.from(
    new Set(manifest.fields.map((field) => field.uiPlugin).filter(Boolean))
  );

  await Promise.all(pluginIds.map((pluginId) => ensurePluginLoaded(pluginId)));
};

// Packages below `web` (the wiki view) load plugins through the registry's loader
setPluginLoader(ensurePluginsForManifest);
