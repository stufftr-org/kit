/**
 * @stufftr/render - Checking a manifest where it is written and published (Q24 on #698): the
 * manifest creator, the dashboard composer, an app or a bot before it publishes one. It loads the
 * manifest as drawing does (`loadForRender`), then checks its spec against the catalog
 * (`specIssues`: json-render's catalog compiled with Zod, the bound props, events, action params,
 * `visible` and `checks`). Zod loads with the check, not before: drawing never needs it.
 */

import type { ManifestIssue } from '@stufftr/manifest/loader';
import { fetchManifestAt } from '@stufftr/manifest/lookup';
import { type LoadedRender, loadForRender, type RenderLoadOptions, specPointer } from './load';
import { privateReads } from './privateState';
import { registeredCatalog, registryLookup } from './registry';

/**
 * A manifest loaded and checked fully: `loadForRender`'s result with the spec's issues added. Its
 * parents are the ones drawing finds, unless `resolve` finds them: the app's, else from relays
 */
export async function checkManifest(
  raw: unknown,
  options: RenderLoadOptions = {}
): Promise<LoadedRender> {
  const loaded = await loadForRender(raw, {
    resolve: (ref) => fetchManifestAt(ref),
    ...options,
  });
  if (!loaded.spec) return loaded;
  const { specIssues } = await import('./validate');
  const catalog = (options.catalog ?? registeredCatalog)();
  const at = specPointer(loaded);
  const found: ManifestIssue[] = specIssues(loaded.spec, catalog, {
    ...(options.checks ? { checks: options.checks } : {}),
  }).map((issue) => ({
    severity: issue.severity,
    code: issue.code,
    path: `${at}${issue.path}`,
    detail: issue.detail ? `${issue.detail}: ${issue.message}` : issue.message,
  }));
  const reads: ManifestIssue[] = privateReads(loaded.spec, registryLookup).map(
    ({ at: read, path, by }) => ({
      severity: 'warning',
      code: 'private-state',
      path: `${at}${read}`,
      detail: `${path} (${by})`,
    })
  );
  return { ...loaded, issues: [...loaded.issues, ...found, ...reads] };
}
