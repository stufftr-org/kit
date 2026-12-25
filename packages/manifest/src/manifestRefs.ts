/**
 * References from a post to other manifests: a field's `input.wikiEntity` and
 * `input.entityManifest` (#651).
 *
 * A reference is a published manifest's `30078:<pubkey>:stufftr:<id>` address (pinned to its
 * author) or a bare id. A bare id stays allowed: lookups try the referencing manifest's author
 * first, then any author (`lookup`). Since anyone can publish a manifest under that id, the loader
 * warns about it (`bare-ref`).
 */

import type { NostrPostManifest } from './types';

// NIP-78's kind (`NIP78_KIND` of `nip78`, which builds on the loader)
const ADDRESS_PREFIX = '30078:';

/** Whether a reference is a bare id rather than an address (`30078:…`, `naddr1…`) */
export const isBareRef = (ref: string): boolean =>
  !ref.startsWith(ADDRESS_PREFIX) && !ref.startsWith('naddr1');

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
  asList(manifest.fields).forEach((field, i) => {
    const input = (field as { input?: Record<string, unknown> } | undefined)?.input;
    add(input?.wikiEntity, `/fields/${i}/input/wikiEntity`);
    add(input?.entityManifest, `/fields/${i}/input/entityManifest`);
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

/** An element's action bindings, as a spec writes them: one, or a list, per event */
type Bindings = Record<string, unknown>;

/**
 * A warning for each "Add" naming its post type by bare id (`composeLinked`'s `params.manifest`,
 * #698; format 2 warned at a section's `add.manifest` the same way), at its JSON pointer
 */
export function composeLinkedRefIssues(
  spec: { elements: Readonly<Record<string, unknown>> },
  base: string
) {
  return Object.entries(spec.elements).flatMap(([id, element]) =>
    Object.entries((element as { on?: Bindings } | undefined)?.on ?? {}).flatMap(
      ([event, written]) => {
        const list = Array.isArray(written);
        return [written].flat().flatMap((binding, i) => {
          const { action, params } = (binding ?? {}) as { action?: unknown; params?: Bindings };
          const ref = params?.manifest;
          if (action !== 'composeLinked' || typeof ref !== 'string' || !isBareRef(ref)) return [];
          const at = `${base}/${id}/on/${event}${list ? `/${i}` : ''}/params/manifest`;
          return [{ severity: 'warning' as const, code: 'bare-ref', path: at, detail: ref }];
        });
      }
    )
  );
}
