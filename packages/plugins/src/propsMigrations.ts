/**
 * @stufftr/plugins/propsMigrations - Migrations of a component's props from one contract version to
 * the next (ADR-0024): a breaking change to a component (or field) raises its `version` and
 * registers a pure function that turns props written for the old version into props for the new
 * one. A manifest records the version each type was written for (its `components`); the renderer
 * runs the migrations from there up to the current version before drawing and checking
 * (`@stufftr/render`'s `componentVersions`), in memory, never republished.
 *
 * Keyed by the element type (`StrStars`, as `components` names it) and the version migrated from.
 * Empty until the first breaking change.
 */

/** One step: props written for version `from` → props for `from + 1` */
export interface PropsMigration {
  from: number;
  /** Pure: returns new props, never changes those given */
  migrate: (props: Readonly<Record<string, unknown>>) => Record<string, unknown>;
}

// Module state: the migrations registered on this page, by `<type>@<from>`
const migrations = new Map<string, PropsMigration>();

const keyOf = (type: string, from: number): string => `${type}@${from}`;

/**
 * Registers how props of `type` (an element type, `StrStars`) move from version `from` to
 * `from + 1`, replacing one registered before; returns the function that removes it
 */
export function registerPropsMigration(type: string, migration: PropsMigration): () => void {
  const key = keyOf(type, migration.from);
  migrations.set(key, migration);
  return () => {
    if (migrations.get(key) === migration) migrations.delete(key);
  };
}

/** The migration of `type`'s props from version `from`; undefined when none is registered */
export const propsMigration = (type: string, from: number): PropsMigration | undefined =>
  migrations.get(keyOf(type, from));
