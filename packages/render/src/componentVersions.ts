/**
 * @stufftr/render/componentVersions - The contract version each component was written for
 * (ADR-0024): a manifest records it in its envelope's `components` (`{ "StrStars": 2 }`; a type
 * absent, or the whole key, is version 1). Loading compares it with the registered contracts'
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
 * each type its bodies use, only those above 1 (`recordComponentVersions`), so manifests of
 * version-1 components stay byte-identical. Pure functions over the envelope.
 */

import { bodyFormat, type Envelope, type Spec, type SpecElement } from '@stufftr/manifest/envelope';
import type { ManifestIssue } from '@stufftr/manifest/loader';
import { propsMigration } from '@stufftr/plugins/propsMigrations';
import type { BuiltCatalog } from './catalog';
import { RENDER_FORMAT } from './schema';

/** A type's current version: undefined for a type the app has no contract for */
export type VersionOf = (type: string) => number | undefined;

/** The registered contracts' versions, from a catalog */
export const catalogVersions =
  (catalog: BuiltCatalog): VersionOf =>
  (type) =>
    catalog.entries.get(type)?.version;

const isRendered = (format: string): boolean => bodyFormat(format).name === RENDER_FORMAT;

const pointerKey = (key: string): string => key.replace(/~/g, '~0').replace(/\//g, '~1');

/** The props after the migrations from `from` to `to`; a step missing or failing: an issue */
export function migrateProps(
  type: string,
  props: Readonly<Record<string, unknown>>,
  from: number,
  to: number
): { props: Readonly<Record<string, unknown>>; problem?: string } {
  let next = props;
  for (let at = from; at < to; at++) {
    const step = propsMigration(type, at);
    if (!step) return { props, problem: `${type} ${at} → ${at + 1}: no migration` };
    try {
      next = step.migrate(next);
    } catch (error) {
      const why = error instanceof Error ? error.message : String(error);
      return { props, problem: `${type} ${at} → ${at + 1}: ${why}` };
    }
  }
  return { props: next };
}

/** One element at the current version: migrated, or as written with what's wrong */
function migrateElement(
  element: SpecElement,
  from: number,
  current: number | undefined,
  path: string
): { element: SpecElement; moved: boolean; issue?: ManifestIssue } {
  if (current === undefined || from === current) return { element, moved: false };
  if (from > current) {
    const issue: ManifestIssue = {
      severity: 'warning',
      code: 'component-newer',
      path: `/components/${pointerKey(element.type)}`,
      detail: `${element.type} ${from} > ${current}`,
    };
    return { element, moved: false, issue };
  }
  const migrated = migrateProps(element.type, element.props ?? {}, from, current);
  if (migrated.problem) {
    const issue: ManifestIssue = {
      severity: 'warning',
      code: 'component-migration',
      path,
      detail: migrated.problem,
    };
    return { element, moved: false, issue };
  }
  return { element: { ...element, props: { ...migrated.props } }, moved: true };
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
  const recorded = envelope.components ?? {};
  const issues = new Map<string, ManifestIssue>();
  let moved = false;
  const body = envelope.body.map((entry, b) => {
    if (!isRendered(entry.format)) return entry;
    const elements = Object.entries(entry.spec.elements).map(([id, element]) => {
      const path = `/body/${b}/spec/elements/${pointerKey(id)}`;
      const from = recorded[element.type] ?? 1;
      const result = migrateElement(element, from, versionOf(element.type), path);
      // One issue per type that is newer, one per element that couldn't move
      if (result.issue && !issues.has(result.issue.path))
        issues.set(result.issue.path, result.issue);
      moved ||= result.moved;
      return [id, result.element] as const;
    });
    return { ...entry, spec: { ...entry.spec, elements: Object.fromEntries(elements) } as Spec };
  });
  return { envelope: moved ? { ...envelope, body } : envelope, issues: [...issues.values()] };
}

/**
 * The envelope as a writer publishes it: `components` records the current version of each type its
 * json-render bodies use, only those above 1 (absent means 1); a type the app has no contract for
 * keeps what was recorded. Without anything to record the key is left out; the same envelope when
 * nothing changes
 */
export function recordComponentVersions(envelope: Envelope, versionOf: VersionOf): Envelope {
  const recorded = envelope.components ?? {};
  const types = new Set(
    (envelope.body ?? [])
      .filter((entry) => isRendered(entry.format))
      .flatMap((entry) => Object.values(entry.spec?.elements ?? {}).map((element) => element?.type))
      .filter((type): type is string => typeof type === 'string')
  );
  const components: Record<string, number> = {};
  for (const type of [...types].sort()) {
    const version = versionOf(type) ?? recorded[type];
    if (version !== undefined && version > 1) components[type] = version;
  }
  const names = Object.keys(components);
  const same =
    names.length === Object.keys(recorded).length &&
    names.every((type) => recorded[type] === components[type]) &&
    (names.length > 0 || envelope.components === undefined);
  if (same) return envelope;
  // `components` before `body`, as the format's example has it
  const { components: _old, body, ...rest } = envelope;
  return {
    ...rest,
    ...(names.length > 0 ? { components } : {}),
    ...(body === undefined ? {} : { body }),
  } as Envelope;
}
