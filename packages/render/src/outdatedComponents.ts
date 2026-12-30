/**
 * @stufftr/render/outdatedComponents - What an editor says about a manifest written for older
 * components (ADR-0024, Q32 on #698). Publishing stamps the current versions
 * (`recordComponentVersions`), so the author is told first:
 *
 * - `outdatedComponents`: the types a manifest uses whose recorded version (absent: `"0.1"`) is older
 *   than the app's, when it is opened, unless its props are the same in both versions;
 * - `unchangedOutdated`: those still outdated and whose elements' props the author hasn't changed
 *   since it was opened, before publishing (the new stamp then is a conscious choice);
 * - `canMigrateComponent` and `migrateComponent`: a registered migration chain
 *   (`@stufftr/plugins/propsMigrations`) applied to the text on the author's request, never
 *   automatically: that type's props rewritten and its version recorded as the current one.
 *
 * Pure functions over the manifest as written (unknown JSON: read defensively).
 */

import { isObject, sameValue } from '@stufftr/core/helpers/json';
import type { Result } from '@stufftr/core/helpers/result';
import {
  type ComponentVersion,
  compareComponentVersions,
  type Envelope,
  FIRST_COMPONENT_VERSION,
} from '@stufftr/manifest/envelope';
import { migrationChain } from '@stufftr/plugins/propsMigrations';
import {
  migrateProps,
  recordedVersions,
  renderedElements,
  replaceElements,
  usedTypes,
  type VersionOf,
} from './componentVersions';

/** Whether the migrations to `current` change none of `type`'s props in the manifest */
const isUnaffected = (
  manifest: unknown,
  type: string,
  from: ComponentVersion,
  current: ComponentVersion
): boolean =>
  renderedElements(manifest)
    .filter(([, , element]) => element.type === type)
    .every(([, , element]) => {
      const props = isObject(element.props) ? element.props : {};
      const migrated = migrateProps(type, props, from, current);
      return !migrated.problem && sameValue(migrated.props, props);
    });

/** A type the manifest records an older version of than the app's */
export interface OutdatedComponent {
  type: string;
  /** The version the manifest was written for (absent: `"0.1"`) */
  recorded: ComponentVersion;
  /** The app's version */
  current: ComponentVersion;
}

/**
 * The types the manifest's json-render bodies use whose recorded version (absent: `"0.1"`) is older
 * than the app's (`versionOf`, e.g. `catalogVersions(registeredCatalog())`), by type; types the app
 * has no contract for are left out, and those whose props the registered migrations leave as they
 * are: what changed isn't used there
 */
export function outdatedComponents(manifest: unknown, versionOf: VersionOf): OutdatedComponent[] {
  const recorded = recordedVersions(manifest);
  return usedTypes(manifest).flatMap((type) => {
    const current = versionOf(type);
    const from = recorded[type] ?? FIRST_COMPONENT_VERSION;
    return current !== undefined &&
      compareComponentVersions(from, current) < 0 &&
      !isUnaffected(manifest, type, from, current)
      ? [{ type, recorded: from, current }]
      : [];
  });
}

/** The props of the elements of `type`, by body and id */
const propsOfType = (manifest: unknown, type: string): unknown[] =>
  renderedElements(manifest)
    .filter(([, , element]) => element.type === type)
    .map(([b, id, element]) => [b, id, element.props ?? {}]);

/**
 * Of the types `current` (the text now) records older than the app's, those that were outdated in
 * `opened` (the text as opened) and whose elements' props the author hasn't changed since: what
 * an editor warns about again before publishing
 */
export function unchangedOutdated(
  opened: unknown,
  current: unknown,
  versionOf: VersionOf
): OutdatedComponent[] {
  const before = new Set(outdatedComponents(opened, versionOf).map((o) => o.type));
  return outdatedComponents(current, versionOf).filter(
    (o) =>
      before.has(o.type) && sameValue(propsOfType(opened, o.type), propsOfType(current, o.type))
  );
}

/** Whether registered migrations lead `type`'s props from `recorded` to `current`, step by step */
export function canMigrateComponent({ type, recorded, current }: OutdatedComponent): boolean {
  return (
    compareComponentVersions(recorded, current) < 0 &&
    migrationChain(type, recorded, current).problem === undefined
  );
}

/**
 * The manifest with the props of every element of `outdated.type` migrated from its recorded
 * version to the current one (the registered chain), and `components` recording the current
 * version (before `body`); fails as a result, with nothing changed, when a step is missing or
 * fails
 */
export function migrateComponent(manifest: unknown, outdated: OutdatedComponent): Result<Envelope> {
  if (!isObject(manifest) || !Array.isArray(manifest.body)) {
    return { success: false, error: new Error('Not a manifest') };
  }
  const { type, recorded, current } = outdated;
  const moved = new Map<unknown, Record<string, unknown>>();
  for (const [, , element] of renderedElements(manifest)) {
    if (element.type !== type) continue;
    const props = isObject(element.props) ? element.props : {};
    const migrated = migrateProps(type, props, recorded, current);
    if (migrated.problem) return { success: false, error: new Error(migrated.problem) };
    moved.set(element, { ...element, props: { ...migrated.props } });
  }
  const components = { ...recordedVersions(manifest), [type]: current };
  return {
    success: true,
    data: replaceElements(manifest, moved, components) as unknown as Envelope,
  };
}
