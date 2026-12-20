/**
 * @stufftr/render/outdatedComponents - What an editor says about a manifest written for older
 * components (ADR-0024, Q32 on #698). Publishing stamps the current versions
 * (`recordComponentVersions`), so the author is told first:
 *
 * - `outdatedComponents`: the types a manifest uses whose recorded version (absent: 1) is older
 *   than the app's, when it is opened;
 * - `unchangedOutdated`: those still outdated and whose elements' props the author hasn't changed
 *   since it was opened, before publishing (the new stamp then is a conscious choice);
 * - `canMigrateComponent` and `migrateComponent`: a registered migration chain
 *   (`@stufftr/plugins/propsMigrations`) applied to the text on the author's request, never
 *   automatically: that type's props rewritten and its version recorded as the current one.
 *
 * Pure functions over the manifest as written (unknown JSON: read defensively).
 */

import type { Result } from '@stufftr/core/helpers/result';
import { bodyFormat, type Envelope } from '@stufftr/manifest/envelope';
import { propsMigration } from '@stufftr/plugins/propsMigrations';
import { migrateProps, type VersionOf } from './componentVersions';
import { RENDER_FORMAT } from './schema';

/** A type the manifest records an older version of than the app's */
export interface OutdatedComponent {
  type: string;
  /** The version the manifest was written for (absent: 1) */
  recorded: number;
  /** The app's version */
  current: number;
}

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The json-render bodies' elements: `[body index, id, element]` */
function elementsOf(manifest: unknown): [number, string, Json][] {
  const body = isObject(manifest) && Array.isArray(manifest.body) ? manifest.body : [];
  return body.flatMap((entry: unknown, b) => {
    if (!isObject(entry) || typeof entry.format !== 'string') return [];
    if (bodyFormat(entry.format).name !== RENDER_FORMAT) return [];
    const elements =
      isObject(entry.spec) && isObject(entry.spec.elements) ? entry.spec.elements : {};
    return Object.entries(elements).flatMap(([id, element]) =>
      isObject(element) ? [[b, id, element] as [number, string, Json]] : []
    );
  });
}

/** The versions the manifest records (`components`), whole numbers only */
function recordedOf(manifest: unknown): Readonly<Record<string, number>> {
  const components = isObject(manifest) ? manifest.components : undefined;
  if (!isObject(components)) return {};
  return Object.fromEntries(
    Object.entries(components).filter(
      (entry): entry is [string, number] => typeof entry[1] === 'number'
    )
  );
}

/**
 * The types the manifest's json-render bodies use whose recorded version (absent: 1) is older
 * than the app's (`versionOf`, e.g. `catalogVersions(registeredCatalog())`), by type; types the app
 * has no contract for are left out
 */
export function outdatedComponents(manifest: unknown, versionOf: VersionOf): OutdatedComponent[] {
  const recorded = recordedOf(manifest);
  const types = new Set(
    elementsOf(manifest)
      .map(([, , element]) => element.type)
      .filter((type): type is string => typeof type === 'string')
  );
  return [...types].sort().flatMap((type) => {
    const current = versionOf(type);
    const from = recorded[type] ?? 1;
    return current !== undefined && from < current ? [{ type, recorded: from, current }] : [];
  });
}

/** JSON with sorted keys: the same value, the same text */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (isObject(value)) {
    const keys = Object.keys(value).sort();
    return `{${keys.map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

/** The props of the elements of `type`, by body and id, as one text */
const propsOfType = (manifest: unknown, type: string): string =>
  canonical(
    elementsOf(manifest)
      .filter(([, , element]) => element.type === type)
      .map(([b, id, element]) => [b, id, element.props ?? {}])
  );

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
    (o) => before.has(o.type) && propsOfType(opened, o.type) === propsOfType(current, o.type)
  );
}

/** Whether registered migrations lead `type`'s props from `recorded` to `current`, step by step */
export function canMigrateComponent({ type, recorded, current }: OutdatedComponent): boolean {
  for (let at = recorded; at < current; at++) if (!propsMigration(type, at)) return false;
  return recorded < current;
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
  const moved = new Map<string, Json>();
  for (const [b, id, element] of elementsOf(manifest)) {
    if (element.type !== type) continue;
    const props = isObject(element.props) ? element.props : {};
    const migrated = migrateProps(type, props, recorded, current);
    if (migrated.problem) return { success: false, error: new Error(migrated.problem) };
    moved.set(`${b}\n${id}`, { ...element, props: { ...migrated.props } });
  }
  const body = manifest.body.map((entry: unknown, b) => {
    if (!isObject(entry) || !isObject(entry.spec) || !isObject(entry.spec.elements)) return entry;
    const elements = Object.fromEntries(
      Object.entries(entry.spec.elements).map(([id, element]) => [
        id,
        moved.get(`${b}\n${id}`) ?? element,
      ])
    );
    return { ...entry, spec: { ...entry.spec, elements } };
  });
  const { components: _old, body: _body, ...rest } = manifest;
  const components = { ...recordedOf(manifest), [type]: current };
  return { success: true, data: { ...rest, components, body } as unknown as Envelope };
}
