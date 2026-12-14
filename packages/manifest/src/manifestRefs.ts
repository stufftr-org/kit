/**
 * References from one manifest to another: `extends`, a field's `input.wikiEntity` and
 * `input.entityManifest`, a section's `add.manifest` (#651).
 *
 * A reference is a published manifest's `30078:<pubkey>:stufftr:<id>` address (pinned to its
 * author) or a bare id. A bare id stays allowed: lookups try the referencing manifest's author
 * first, then any author (`lookup`). Since anyone can publish a manifest under that id, the loader
 * warns about it (`bare-ref`).
 */

import type { NostrPostManifest } from './types';

// NIP-78's kind (`NIP78_KIND` of `nip78`, which builds on the loader)
const ADDRESS_PREFIX = '30078:';

/** Whether a reference is a bare id rather than a `30078:` address */
export const isBareRef = (ref: string): boolean => !ref.startsWith(ADDRESS_PREFIX);

interface ManifestRef {
  ref: string;
  /** Where, as a JSON pointer into the manifest */
  path: string;
}

const asList = (value: unknown): unknown[] => (Array.isArray(value) ? value : [value]);

/** The references a manifest makes to other manifests, as written */
export function manifestRefs(manifest: NostrPostManifest): ManifestRef[] {
  const refs: ManifestRef[] = [];
  const add = (value: unknown, path: string) => {
    if (typeof value === 'string') refs.push({ ref: value, path });
  };
  const parents = manifest.extends;
  if (Array.isArray(parents)) {
    parents.forEach((ref, i) => {
      add(ref, `/extends/${i}`);
    });
  } else add(parents, '/extends');
  asList(manifest.fields).forEach((field, i) => {
    const input = (field as { input?: Record<string, unknown> } | undefined)?.input;
    add(input?.wikiEntity, `/fields/${i}/input/wikiEntity`);
    add(input?.entityManifest, `/fields/${i}/input/entityManifest`);
  });
  asList(manifest.view?.sections).forEach((section, i) => {
    const sectionAdd = (section as { add?: { manifest?: unknown } } | undefined)?.add;
    add(sectionAdd?.manifest, `/view/sections/${i}/add/manifest`);
  });
  return refs;
}

/** A warning for each reference by bare id: it isn't pinned to an author */
export const bareRefIssues = (manifest: NostrPostManifest) =>
  manifestRefs(manifest)
    .filter(({ ref }) => isBareRef(ref))
    .map(({ ref, path }) => ({
      severity: 'warning' as const,
      code: 'bare-ref',
      path,
      detail: ref,
    }));
