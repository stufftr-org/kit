/**
 * @stufftr/plugin-wiki-entity - Entities in form JSON
 *
 * How a picker field asks for its entities in form JSON (`jsonSchema`): by what tells an entity
 * apart, its name and its links (the entity manifest's fields written as `r` or `i` tags), and its
 * hashtags (`t` tags), e.g. a musician's name, Bandcamp or Instagram profile and genres. Hashtags
 * prefill a new page and qualify its slug when the name is taken. `entityItems` reads them back with the
 * NIP-73 ids (`i` tags) the links give, to look the entities' pages up (`resolveEntities`).
 */

import { isWebUrl } from '@stufftr/core/helpers/url';
import { parseFormJson } from '@stufftr/manifest/formJson';
import { getFieldTargets } from '@stufftr/manifest/manifestMappings';
import type { NostrPostManifest, PostField } from '@stufftr/manifest/types';
import { isListType } from '@stufftr/manifest/valueSchema';
import { getField } from '@stufftr/plugins/fields';
import { formJsonSchema } from '@stufftr/plugins/formJson';
import { nameFieldId } from '@stufftr/wiki';

/** One entity as form JSON gave it */
export interface EntityItem {
  name: string;
  /** NIP-73 ids of its links (`i` tag values), e.g. canonical profile URLs */
  ids: string[];
  /** The entity's form data: its name, links and hashtags, to create or update its page with */
  prefill: Record<string, unknown>;
}

const isLinkField = (field: PostField): boolean =>
  getFieldTargets(field).some(
    (t) => t.target === 'tag' && (t.tagName === 'r' || t.tagName === 'i')
  );

const isHashtagField = (field: PostField): boolean =>
  getFieldTargets(field).some((t) => t.target === 'tag' && t.tagName === 't');

/** An entity manifest's link fields (written as `r` or `i` tags) */
export const linkFields = (manifest: NostrPostManifest): PostField[] =>
  manifest.fields.filter(isLinkField);

/** The id of an entity manifest's name field: its title template's, else the first required string */
const nameOf = (manifest: NostrPostManifest): string | undefined =>
  nameFieldId(manifest) ?? manifest.fields.find((f) => f.required && f.type === 'string')?.id;

/** The fields that tell an entity of this type apart: its name, links and hashtags */
export const identityFields = (manifest: NostrPostManifest): PostField[] => {
  const nameId = nameOf(manifest);
  return manifest.fields.filter(
    (field) => field.id === nameId || isLinkField(field) || isHashtagField(field)
  );
};

const identityManifest = (manifest: NostrPostManifest): NostrPostManifest => ({
  ...manifest,
  publishFormats: undefined,
  fields: identityFields(manifest),
});

/** The JSON Schema of one entity of this type: its name, links and hashtags, as the type's fields ask */
export const entityJsonSchema = (manifest: NostrPostManifest): Record<string, unknown> =>
  formJsonSchema(identityManifest(manifest));

/** The `i` tag values a field's value gives: its plugin's extra `i` tags, or itself for `i` fields */
const idsOf = (field: PostField, value: unknown): string[] => {
  const fromPlugin = getField(field.uiPlugin)
    ?.extraTags?.(value, field)
    .flatMap((tag) => (tag[0] === 'i' && tag[1] ? [tag[1]] : []));
  if (fromPlugin?.length) return fromPlugin;
  const isIdField = getFieldTargets(field).some((t) => t.target === 'tag' && t.tagName === 'i');
  return isIdField
    ? (Array.isArray(value) ? value : [value]).filter((v) => typeof v === 'string')
    : [];
};

/** The ids and links a page's form gives to know the entity by: a field plugin says which (`ids.all`) */
export const formIds = (manifest: NostrPostManifest, values: Record<string, unknown>): string[] => [
  ...new Set(
    linkFields(manifest).flatMap((field) =>
      [values[field.id]].flat().flatMap((value) => {
        const known = getField(field.uiPlugin)?.ids?.all?.(value);
        return known ? known.map(({ id }) => id) : idsOf(field, value);
      })
    )
  ),
];

/** Form data for a new page: its name, and each id in the first link field that takes it */
export const prefillOf = (
  manifest: NostrPostManifest,
  name: string,
  ids: readonly string[]
): Record<string, unknown> => {
  const nameId = nameOf(manifest);
  const prefill: Record<string, unknown> = nameId ? { [nameId]: name } : {};
  for (const id of ids) {
    const field = linkFields(manifest).find((f) => {
      const list = isListType(f.type);
      const takes = isWebUrl(id) || !list;
      return takes && (list || prefill[f.id] === undefined);
    });
    if (!field) continue;
    prefill[field.id] = isListType(field.type) ? [prefill[field.id] ?? [], id].flat() : id;
  }
  return prefill;
};

/** One entity given as an object in `entityJsonSchema`'s shape */
const objectItem = (item: unknown, manifest: NostrPostManifest, nameId: string): EntityItem[] => {
  const parsed = parseFormJson(identityManifest(manifest), item);
  if (!parsed.success) return [];
  const prefill = parsed.data.formData;
  const name = prefill[nameId];
  if (typeof name !== 'string' || !name.trim()) return [];
  const ids = identityFields(manifest).flatMap((field) =>
    field.id in prefill ? idsOf(field, prefill[field.id]) : []
  );
  return [{ name: name.trim(), ids: [...new Set(ids)], prefill }];
};

/**
 * The entities in a picker field's form JSON value: objects in `entityJsonSchema`'s shape, or
 * plain names (without an entity manifest)
 */
export const entityItems = (value: unknown, manifest?: NostrPostManifest): EntityItem[] => {
  const nameId = manifest && nameOf(manifest);
  return (Array.isArray(value) ? value : [value]).flatMap((item): EntityItem[] => {
    if (typeof item === 'string') {
      const name = item.trim();
      return name ? [{ name, ids: [], prefill: nameId ? { [nameId]: name } : {} }] : [];
    }
    return manifest && nameId ? objectItem(item, manifest, nameId) : [];
  });
};
