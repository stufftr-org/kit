/**
 * @stufftr/render/componentVersions - The contract version each component was written for
 * (ADR-0024): a manifest records it in its envelope's `components` (`{ "StrStars": "0.2" }`; a
 * type absent, or the whole key, is `"0.1"`). Loading compares it with the registered contracts'
 * versions (`CatalogEntry.version`):
 *
 * - older: the registered migrations (`@stufftr/plugins/propsMigrations`) run from the recorded
 *   version up to the current one, before the spec is drawn or checked; a step that's missing or
 *   fails leaves the element's props as written, drawn tolerantly, with a warning
 *   (`component-migration`);
 * - newer (an app older than the manifest): the props are left as written and drawn tolerantly
 *   (Q24 on #698), with a warning (`component-newer`).
 *
 * Writing a manifest (the dashboard composer, the manifest creator) records the current version of
 * each type its bodies use, only those above `"0.1"` (`recordComponentVersions`), so manifests
 * of unchanged components stay byte-identical. Pure functions over the envelope.
 */

import { escapePointer, isObject } from '@stufftr/core/helpers/json';
import {
  bodyFormat,
  type ComponentVersion,
  compareComponentVersions,
  type Envelope,
  FIRST_COMPONENT_VERSION,
  isComponentVersion,
  type SpecElement,
} from '@stufftr/manifest/envelope';
import type { ManifestIssue } from '@stufftr/manifest/loader';
import { migrationChain } from '@stufftr/plugins/propsMigrations';
import type { BuiltCatalog } from './catalog';
import { RENDER_FORMAT } from './schema';

/** A type's current version: undefined for a type the app has no contract for */
export type VersionOf = (type: string) => ComponentVersion | undefined;

/** The registered contracts' versions, from a catalog */
export const catalogVersions =
  (catalog: BuiltCatalog): VersionOf =>
  (type) =>
    catalog.entries.get(type)?.version;

type Json = Record<string, unknown>;

/** The elements of a manifest's json-render bodies, read defensively (unknown JSON) */
export function renderedElements(manifest: unknown): [body: number, id: string, element: Json][] {
  const body = isObject(manifest) && Array.isArray(manifest.body) ? manifest.body : [];
  return body.flatMap((entry: unknown, b) => {
    if (!isObject(entry) || typeof entry.format !== 'string' || !isObject(entry.spec)) return [];
    if (bodyFormat(entry.format).name !== RENDER_FORMAT) return [];
    const elements = isObject(entry.spec.elements) ? entry.spec.elements : {};
    return Object.entries(elements).flatMap(([id, element]) =>
      isObject(element) ? [[b, id, element] as [number, string, Json]] : []
    );
  });
}

/** The element types the json-render bodies use, sorted */
export const usedTypes = (manifest: unknown): string[] => {
  const types = renderedElements(manifest).map(([, , element]) => element.type);
  return [...new Set(types.filter((type) => typeof type === 'string'))].sort();
};

/** The versions the manifest records (`components`), versions only */
export function recordedVersions(manifest: unknown): Readonly<Record<string, ComponentVersion>> {
  const components = isObject(manifest) && isObject(manifest.components) ? manifest.components : {};
  return Object.fromEntries(
    Object.entries(components).filter((entry): entry is [string, ComponentVersion] =>
      isComponentVersion(entry[1])
    )
  );
}

/**
 * The manifest with the elements `moved` replaces (by the element as read) and, given
 * `components`, those (left out when empty) before `body`, as the format's example has it
 */
export function replaceElements(
  manifest: Json,
  moved: ReadonlyMap<unknown, Json>,
  components?: Json
): Json {
  const body = Array.isArray(manifest.body)
    ? manifest.body.map((entry: unknown) => {
        if (!isObject(entry) || !isObject(entry.spec) || !isObject(entry.spec.elements))
          return entry;
        const elements = Object.entries(entry.spec.elements).map(([id, e]) => [
          id,
          moved.get(e) ?? e,
        ]);
        return { ...entry, spec: { ...entry.spec, elements: Object.fromEntries(elements) } };
      })
    : manifest.body;
  if (!components) return { ...manifest, body };
  const { components: _old, body: _body, ...rest } = manifest;
  return {
    ...rest,
    ...(Object.keys(components).length > 0 ? { components } : {}),
    ...(body === undefined ? {} : { body }),
  };
}

/** The props after the migrations from `from` to `to`; a step missing or failing: an issue */
export function migrateProps(
  type: string,
  props: Readonly<Record<string, unknown>>,
  from: ComponentVersion,
  to: ComponentVersion
): { props: Readonly<Record<string, unknown>>; problem?: string } {
  const chain = migrationChain(type, from, to);
  if (chain.problem !== undefined) return { props, problem: chain.problem };
  let next = props;
  for (const step of chain.steps) {
    try {
      next = step.migrate(next);
    } catch (error) {
      const why = error instanceof Error ? error.message : String(error);
      return { props, problem: `${type} ${step.from} → ${step.to}: ${why}` };
    }
  }
  return { props: next };
}

/**
 * The envelope with the props of its json-render bodies migrated to the current versions, and what
 * it found: `component-newer` per type recorded newer than the app's (at `/components/<type>`),
 * `component-migration` per element a migration couldn't move. The same envelope when nothing
 * moved
 */
export function migrateEnvelope(
  envelope: Envelope,
  versionOf: VersionOf
): { envelope: Envelope; issues: ManifestIssue[] } {
  const recorded = recordedVersions(envelope);
  const issues = new Map<string, ManifestIssue>();
  const add = (issue: ManifestIssue) => {
    // One issue per type that is newer, one per element that couldn't move
    if (!issues.has(issue.path)) issues.set(issue.path, issue);
  };
  const moved = new Map<unknown, Json>();
  for (const [b, id, element] of renderedElements(envelope)) {
    const type = element.type as SpecElement['type'];
    const from = recorded[type] ?? FIRST_COMPONENT_VERSION;
    const current = versionOf(type);
    if (current === undefined || compareComponentVersions(from, current) === 0) continue;
    if (compareComponentVersions(from, current) > 0) {
      const path = `/components/${escapePointer(type)}`;
      add({
        severity: 'warning',
        code: 'component-newer',
        path,
        detail: `${type} ${from} > ${current}`,
      });
      continue;
    }
    const props = isObject(element.props) ? element.props : {};
    const { props: next, problem } = migrateProps(type, props, from, current);
    const path = `/body/${b}/spec/elements/${escapePointer(id)}`;
    if (problem) add({ severity: 'warning', code: 'component-migration', path, detail: problem });
    else moved.set(element, { ...element, props: { ...next } });
  }
  return {
    envelope:
      moved.size > 0
        ? (replaceElements(envelope as unknown as Json, moved) as unknown as Envelope)
        : envelope,
    issues: [...issues.values()],
  };
}

/**
 * The envelope as a writer publishes it: `components` records the current version of each type its
 * json-render bodies use, only those above `"0.1"` (absent means `"0.1"`); a type the app has no contract for
 * keeps what was recorded. Without anything to record the key is left out; the same envelope when
 * nothing changes
 */
export function recordComponentVersions(envelope: Envelope, versionOf: VersionOf): Envelope {
  const recorded = envelope.components ?? {};
  const components: Record<string, ComponentVersion> = {};
  for (const type of usedTypes(envelope)) {
    const version = versionOf(type) ?? recorded[type];
    if (version !== undefined && compareComponentVersions(version, FIRST_COMPONENT_VERSION) > 0) {
      components[type] = version;
    }
  }
  const names = Object.keys(components);
  const same =
    names.length === Object.keys(recorded).length &&
    names.every((type) => recorded[type] === components[type]) &&
    (names.length > 0 || envelope.components === undefined);
  if (same) return envelope;
  return replaceElements(envelope as unknown as Json, new Map(), components) as unknown as Envelope;
}
