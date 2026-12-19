/**
 * @stufftr/render - Loading a manifest to render (#694), in the order #690 settled:
 *
 * 1. the envelope read and its `extends` merged (`@stufftr/manifest/envelopeLoader`);
 * 2. the body in this renderer's format picked (`json-render`, `RENDER_VERSIONS`);
 * 3. the stubs of the types its spec uses loaded, so their contracts are in the catalog;
 * 4. the spec checked against the catalog (`specIssues`).
 *
 * The spec's issues are added to the loader's, with pointers into the envelope.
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
import type { ManifestIssue } from '@stufftr/manifest/loader';
import type { BuiltCatalog } from './catalog';
import { hiddenRequiredIssues } from './hiddenChecks';
import { registeredCatalog } from './registry';
import { RENDER_FORMAT, RENDER_VERSIONS } from './schema';
import { loadSpecTypes, specIssues } from './validate';

/** The formats this renderer reads, for `pickBody` */
export const RENDER_FORMATS = [{ name: RENDER_FORMAT, versions: RENDER_VERSIONS }] as const;

export interface RenderLoadOptions extends Omit<EnvelopeOptions, 'formats' | 'parents'> {
  /** Finds a parent `extends` names (a registered manifest, or one fetched from relays) */
  resolve?: (ref: string) => Promise<Envelope | undefined>;
  /** The catalog to check against; default the registered one (`registeredCatalog`) */
  catalog?: () => BuiltCatalog;
  /** The app's own check functions, beside json-render's and `rule` */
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

/** Loads a manifest (parsed JSON) for rendering: envelope, parents, stubs, the spec's checks */
export async function loadForRender(
  raw: unknown,
  options: RenderLoadOptions = {}
): Promise<LoadedRender> {
  const { resolve, catalog = registeredCatalog, checks, ...rest } = options;
  const envelopeOptions = { ...rest, formats: RENDER_FORMATS };
  const loaded = resolve
    ? await resolveEnvelope(raw, resolve, envelopeOptions)
    : loadEnvelope(raw, envelopeOptions);
  if (!loaded.body || loaded.issues.some((issue) => issue.severity === 'fatal')) return loaded;

  const spec = loaded.body.entry.spec as unknown as Spec;
  await loadSpecTypes(spec, catalog());
  const at = `/body/${loaded.body.index}/spec`;
  const found: ManifestIssue[] = specIssues(spec, catalog(), { ...(checks ? { checks } : {}) }).map(
    (issue) => ({
      severity: issue.severity,
      code: issue.code,
      path: `${at}${issue.path}`,
      detail: issue.detail ? `${issue.detail}: ${issue.message}` : issue.message,
    })
  );
  return {
    ...loaded,
    spec,
    issues: [...loaded.issues, ...found, ...hiddenRequiredIssues(spec, at)],
  };
}
