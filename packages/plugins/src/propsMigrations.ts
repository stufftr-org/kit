/**
 * @stufftr/plugins/propsMigrations - Contract versions of components, and migrations of their
 * props from one version to a later one (ADR-0024).
 *
 * A component keeps its name; its contract version says which shape a manifest was written for.
 * Versions are strings like the format's and the kit's (`"0.1"`, `"0.2"`, `"0.10"`; `ComponentVersion`
 * of `@stufftr/manifest/envelope`): absent means `"0.1"`, and only a breaking change raises it. Until 1.0 a breaking
 * change may ship without a migration (old manifests are still recognised, and the editor warns).
 *
 * A manifest records the version each type was written for (its `components`); the renderer runs
 * the registered migrations from there up to the current version before drawing and checking
 * (`@stufftr/render`'s `componentVersions`), in memory, never republished. Keyed by the element
 * type (`StrStars`, as `components` names it) and the version migrated from. Empty until the first
 * breaking change.
 */

import {
  type ComponentVersion,
  compareComponentVersions,
  isComponentVersion,
} from '@stufftr/manifest/envelope';

/** One step: props written for version `from` → props for the later version `to` */
export interface PropsMigration {
  from: ComponentVersion;
  to: ComponentVersion;
  /** Pure: returns new props, never changes those given */
  migrate: (props: Readonly<Record<string, unknown>>) => Record<string, unknown>;
}

// Module state: the migrations registered on this page, by `<type>@<from>`
const migrations = new Map<string, PropsMigration>();

const keyOf = (type: string, from: ComponentVersion): string => `${type}@${from}`;

/**
 * Registers how props of `type` (an element type, `StrStars`) move from version `from` to `to`,
 * replacing one registered from the same version; returns the function that removes it. Throws
 * when `to` isn't later than `from` (a programming error)
 */
export function registerPropsMigration(type: string, migration: PropsMigration): () => void {
  if (
    !isComponentVersion(migration.from) ||
    !isComponentVersion(migration.to) ||
    compareComponentVersions(migration.from, migration.to) >= 0
  ) {
    throw new Error(
      `${type}: a migration goes to a later version (${migration.from} → ${migration.to})`
    );
  }
  const key = keyOf(type, migration.from);
  migrations.set(key, migration);
  return () => {
    if (migrations.get(key) === migration) migrations.delete(key);
  };
}

/** The migration of `type`'s props from version `from`; undefined when none is registered */
export const propsMigration = (type: string, from: ComponentVersion): PropsMigration | undefined =>
  migrations.get(keyOf(type, from));

/**
 * The registered steps that lead `type`'s props from `from` to `to`, in order; a problem when a
 * step is missing or one would pass `to`
 */
export function migrationChain(
  type: string,
  from: ComponentVersion,
  to: ComponentVersion
): { steps: PropsMigration[]; problem?: undefined } | { steps?: undefined; problem: string } {
  const steps: PropsMigration[] = [];
  let at = from;
  while (compareComponentVersions(at, to) < 0) {
    const step = propsMigration(type, at);
    if (!step || compareComponentVersions(step.to, to) > 0) {
      return { problem: `${type} ${at} → ${to}: no migration` };
    }
    steps.push(step);
    at = step.to;
  }
  return { steps };
}
