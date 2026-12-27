/**
 * @stufftr/render - Loading a manifest to render (#694), in the order #690 settled:
 *
 * 1. the envelope read and its `extends` merged (`@stufftr/manifest/envelopeLoader`);
 * 2. the body in this renderer's format picked (`json-render`, `RENDER_VERSIONS`);
 * 3. the stubs of the types its spec uses loaded, so their contracts are in the catalog;
 * 4. props written for older versions of a component migrated to the current one, from the
 *    versions the envelope records (`components`, ADR-0024; `componentVersions`): loaded again
 *    with them, so the post and its checks read the migrated props. Newer ones draw as written.
 *
 * Drawing doesn't check the spec against the catalog (Q24 on #698): it is checked where it is
 * written and published (`checkManifest`, which also loads Zod). What drawing relies on runs here
 * or when drawing, without Zod: the envelope loader's size, element and depth limits and its
 * `pattern` checks, the setup warnings (`hidden-required`), and at run time the read-only `/host`,
 * the propagation breaker, actions only on submit or a press after consent, unknown types shown
 * as "can't be shown here", and components that take a bad prop break only themselves.
 */

import type { Spec } from '@json-render/core';
import type { Envelope } from '@stufftr/manifest/envelope';
import {
  type EnvelopeOptions,
  type LoadedEnvelope,
  loadEnvelope,
  parentRefs,
  resolveEnvelope,
} from '@stufftr/manifest/envelopeLoader';
import { mergeEnvelope } from '@stufftr/manifest/envelopeMerge';
import type { BuiltCatalog } from './catalog';
import { catalogVersions, migrateEnvelope } from './componentVersions';
import { hiddenRequiredIssues } from './hiddenChecks';
import { previewIssues } from './postPreview';
import { registeredCatalog } from './registry';
import { RENDER_FORMAT, RENDER_VERSIONS } from './schema';
import { loadSpecTypes } from './specLoading';

/** The formats this renderer reads, for `pickBody` */
export const RENDER_FORMATS = [{ name: RENDER_FORMAT, versions: RENDER_VERSIONS }] as const;

export interface RenderLoadOptions extends Omit<EnvelopeOptions, 'formats' | 'parents'> {
  /** Finds a parent `extends` names (a registered manifest, or one fetched from relays) */
  resolve?: (ref: string) => Promise<Envelope | undefined>;
  /** The catalog whose stubs are loaded and to check against; default the registered one */
  catalog?: () => BuiltCatalog;
  /** The app's own check functions, beside json-render's and `rule` (`checkManifest`) */
  checks?: readonly string[];
}

export interface LoadedRender extends LoadedEnvelope {
  /** The spec to render (the picked body's, contracts spread in) */
  spec?: Spec;
}

/**
 * The merged parents of a manifest's `extends` (each with its own parents), for a composer that
 * writes only a child's changes (#697); none without `extends` or when one isn't found
 */
export async function loadParents(
  raw: unknown,
  resolve: (ref: string) => Promise<Envelope | undefined>
): Promise<Envelope | undefined> {
  const refs = parentRefs(raw);
  if (refs.length === 0) return undefined;
  const parents: Envelope[] = [];
  for (const ref of refs) {
    const found = await resolve(ref);
    const loaded = found ? await resolveEnvelope(found, resolve, {}, new Set([ref])) : undefined;
    if (!loaded?.merged) return undefined;
    parents.push(loaded.merged);
  }
  const [first, ...rest] = parents;
  return first && rest.reduce((base, next) => mergeEnvelope(base, next).envelope, first);
}

/** Where a loaded manifest's spec is, as a JSON Pointer into the envelope */
export const specPointer = (loaded: LoadedEnvelope): string =>
  `/body/${loaded.body?.index ?? 0}/spec`;

/** Loads a manifest (parsed JSON) to draw: envelope, parents, stubs; not checked (see above) */
export async function loadForRender(
  raw: unknown,
  options: RenderLoadOptions = {}
): Promise<LoadedRender> {
  const { resolve, catalog = registeredCatalog, checks: _checks, ...rest } = options;
  const load = (extra: Pick<EnvelopeOptions, 'migrate'> = {}) => {
    const envelopeOptions = { ...rest, ...extra, formats: RENDER_FORMATS };
    return resolve
      ? resolveEnvelope(raw, resolve, envelopeOptions)
      : Promise.resolve(loadEnvelope(raw, envelopeOptions));
  };
  const unusable = (loaded: LoadedEnvelope) =>
    !loaded.body || !loaded.envelope || loaded.issues.some((issue) => issue.severity === 'fatal');
  let loaded = await load();
  if (unusable(loaded)) return loaded;

  await loadSpecTypes(loaded.body?.entry.spec as unknown as Spec, catalog());
  const versions = migrateEnvelope(loaded.envelope as Envelope, catalogVersions(catalog()));
  if (versions.envelope !== loaded.envelope) {
    // Props moved: loaded again with them, so the post and its checks read the migrated props
    loaded = await load({ migrate: () => versions });
    if (unusable(loaded)) return loaded;
  } else {
    loaded = { ...loaded, issues: [...loaded.issues, ...versions.issues] };
  }
  const spec = loaded.body?.entry.spec as unknown as Spec;
  return {
    ...loaded,
    spec,
    issues: [
      ...loaded.issues,
      ...hiddenRequiredIssues(spec, specPointer(loaded)),
      ...previewIssues(loaded.post),
    ],
  };
}
