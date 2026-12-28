/**
 * @stufftr/plugins/fields - Field plugins: the registry of field types, by a field's `uiPlugin`
 *
 * A package registers its field when its `/web` entry loads (data and UI), and a stub from its
 * small `/stub` entry (`{ id, type, load }`), so the field loads by id when a manifest uses it.
 * A later registration wins: an app can replace a package's field.
 */

import type { RegisterOptions } from '@stufftr/core/helpers/registry';
import { createRegistry } from '@stufftr/core/helpers/registry';
import { flatFields } from '@stufftr/manifest/groupFields';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import type { FieldPlugin, FieldType } from './types';

// Module state: the fields registered on this page
const fields = createRegistry<FieldPlugin>();

/** Registers a field plugin (or a stub with `load`); returns the function that removes it */
export const registerField = (field: FieldPlugin, options?: RegisterOptions): (() => void) =>
  fields.register(field, options);

/** The field plugin registered under `id` (a stub until it's loaded) */
export const getField = (id: string): FieldPlugin | undefined => fields.get(id);

/** Every registered field plugin */
export const listFields = (): readonly FieldPlugin[] => fields.list();

/** Loads a field registered as a stub (its `/web` entry), then answers `getField(id)` */
export const loadField = (id: string): Promise<FieldPlugin | undefined> => fields.load(id);

/** Calls `listener` whenever fields are registered or removed */
export const onFieldsChange = (listener: () => void): (() => void) => fields.onChange(listener);

/** The field plugins that take values of `type` */
export const fieldsTaking = (type: FieldType): FieldPlugin[] =>
  fields.list().filter((f) => [f.type].flat().includes(type));

/** The field that knows an id's scheme (`osm` in `osm:node:1`), loaded; the last registered wins */
export function loadFieldOfId(id: string): Promise<FieldPlugin | undefined> {
  const scheme = id.split(':', 1)[0] ?? '';
  const known = fields.list().filter((field) => field.ids?.schemes.includes(scheme));
  const field = known[known.length - 1];
  return field ? loadField(field.id) : Promise.resolve(undefined);
}

/**
 * Loads the field plugins a manifest uses (their `/web` entries, for fields registered as stubs);
 * fields without a stub stay as they are
 */
export const loadFieldsFor = async (manifest: NostrPostManifest | undefined): Promise<void> => {
  if (!manifest) return;
  const ids = new Set(
    flatFields(manifest.fields)
      .map((field) => field.uiPlugin)
      .filter(Boolean)
  );
  await Promise.all([...ids].map((id) => loadField(id).catch(() => undefined)));
};
