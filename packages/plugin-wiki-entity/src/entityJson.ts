/**
 * @stufftr/plugin-wiki-entity - Entities in form JSON
 *
 * How a picker field asks for its entities in form JSON (`jsonSchema`): by what tells an entity
 * apart, its name and its links (the entity manifest's fields written as `r` or `i` tags), and its
 * hashtags (`t` tags), e.g. a musician's name, Bandcamp or Instagram profile and genres. Hashtags
 * prefill a new page and qualify its slug when the name is taken. `entityItems` reads them back with the
 * ids and links its page would have in tags, to look the entities' pages up (`resolveEntities`).
 */

import { isWebUrl } from '@stufftr/core/helpers/url';
import { subjectIds } from '@stufftr/core/nostr/nip73';
import { parseFormJson } from '@stufftr/manifest/formJson';
import { getFieldTargets } from '@stufftr/manifest/manifestMappings';
import type { NostrPostManifest, PostField } from '@stufftr/manifest/types';
import { isListType } from '@stufftr/manifest/valueSchema';
import { formJsonSchema } from '@stufftr/plugins/formJson';
import { manifestToWikiEvent, nameFieldId } from '@stufftr/wiki';

/** One entity as form JSON gave it */
export interface EntityItem {
  name: string;
  /** Its ids, as its page has them in `i` tags */
  ids: string[];
  /** Its links, as its page has them in `r` tags */
  links: string[];
  /** The entity's form data: its name, links and hashtags, to create or update its page with */
  prefill: Record<string, unknown>;
}

const hasTag = (field: PostField, tag: string): boolean =>
  getFieldTargets(field).some((t) => t.target === 'tag' && t.tagName === tag);

const isLinkField = (field: PostField): boolean => hasTag(field, 'r') || hasTag(field, 'i');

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
    (field) => field.id === nameId || isLinkField(field) || hasTag(field, 't')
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

/** The ids (`i`) and links (`r`) in a page's tags: as its manifest's fields write them */
export const idsOfPage = (tags: string[][]): Pick<EntityItem, 'ids' | 'links'> => ({
  ids: [...new Set(subjectIds(tags))],
  links: [...new Set(tags.flatMap(([name, v]) => (name === 'r' && isWebUrl(v) ? [v] : [])))],
});

/** Form data for a new page: its name, and each id and link in the first field for it that has room */
export const prefillOf = (
  manifest: NostrPostManifest,
  { name, ids, links }: Pick<EntityItem, 'name' | 'ids' | 'links'>
): Record<string, unknown> => {
  const nameId = nameOf(manifest);
  const prefill: Record<string, unknown> = nameId ? { [nameId]: name } : {};
  const fill = (tag: 'i' | 'r', values: string[]) => {
    for (const value of values) {
      const field = manifest.fields.find(
        (f) => hasTag(f, tag) && (isListType(f.type) || prefill[f.id] === undefined)
      );
      if (field)
        prefill[field.id] = isListType(field.type)
          ? [prefill[field.id] ?? [], value].flat()
          : value;
    }
  };
  fill('i', ids);
  fill('r', links);
  return prefill;
};

/** One entity given as an object in `entityJsonSchema`'s shape */
const objectItem = (item: unknown, manifest: NostrPostManifest, nameId: string): EntityItem[] => {
  const parsed = parseFormJson(identityManifest(manifest), item);
  if (!parsed.success) return [];
  const prefill = parsed.data.formData;
  const name = prefill[nameId];
  if (typeof name !== 'string' || !name.trim()) return [];
  const { tags } = manifestToWikiEvent(identityManifest(manifest), prefill);
  return [{ name: name.trim(), ...idsOfPage(tags), prefill }];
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
      return name ? [{ name, ids: [], links: [], prefill: nameId ? { [nameId]: name } : {} }] : [];
    }
    return manifest && nameId ? objectItem(item, manifest, nameId) : [];
  });
};
