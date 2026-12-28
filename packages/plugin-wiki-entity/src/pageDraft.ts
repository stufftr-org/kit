/**
 * @stufftr/plugin-wiki-entity - A page filled in in the picker's create dialog, published with
 * the post: the dialog doesn't publish it, the picked value becomes an unlinked entity with the
 * form as its `prefill` and `createPage`, and the post's publish creates the page and links it
 * (`createEntityPage`), as the venue hub does for venues. One signature per page, with the post.
 */

import type { NostrPostManifest } from '@stufftr/manifest/types';
import type { PostField } from '@stufftr/plugins/types';
import { manifestToWikiEvent } from '@stufftr/wiki';
import {
  entityNameField,
  pickedEntities,
  type WikiEntityConfig,
  type WikiEntityData,
} from './core';
import { idsOfPage } from './entityJson';
import { createsPage } from './entityPage';

/** What the create dialog's `StrPost` fills in: the page's tags and its values */
export interface PageForm {
  event: { tags: string[][] };
  formData: Record<string, unknown>;
}

/** The tags the page would get (its title, its `i` ids), as the wiki writes it */
export const pageTags = (post: NostrPostManifest, values: Record<string, unknown>): string[][] =>
  manifestToWikiEvent(post, values).tags;

/**
 * The unlinked entity a filled-in create form stands for: named by its name field, with the ids and
 * links its page would have in tags, and the form to create the page from. The author can untick the page: the post then
 * keeps the name and ids. Of the entity it `replaces` it has the ids the form didn't show (`prefill`)
 */
export const entityFromPageForm = (
  manifest: NostrPostManifest,
  form: PageForm,
  replaces?: WikiEntityData,
  prefill: Record<string, unknown> = {}
): WikiEntityData => {
  const { ids, links } = idsOfPage(form.event.tags);
  const shown = idsOfPage(pageTags(manifest, prefill));
  const kept = (before: string[] = [], inForm: string[]) =>
    before.filter((id) => !inForm.includes(id));
  const nameField = entityNameField(manifest);
  const name = nameField ? form.formData[nameField] : undefined;
  const title = form.event.tags.find((t) => t[0] === 'title')?.[1];
  return {
    dTag: '',
    resolvedPubkey: '',
    externalIds: [...new Set([...ids, ...kept(replaces?.externalIds, shown.ids)])],
    links: [...new Set([...links, ...kept(replaces?.links, shown.links)])],
    displayName: (typeof name === 'string' && name.trim()) || title || replaces?.displayName,
    unlinked: true,
    prefill: { ...form.formData },
    // Edited again, the author's tick stays
    createPage: !replaces?.filled || createsPage(replaces),
    filled: true,
  };
};

const nameKey = (entity: WikiEntityData): string => entity.displayName?.trim().toLowerCase() ?? '';

/**
 * The picked entities with `entity` in the place of `replaces`, else in the place of a page to
 * create with the same name (the same one filled in again, #668), else added
 */
export const withEntity = (
  picked: WikiEntityData[],
  entity: WikiEntityData,
  replaces?: WikiEntityData
): WikiEntityData[] => {
  const same =
    replaces && picked.includes(replaces)
      ? replaces
      : picked.find(
          (e) =>
            e.unlinked &&
            (e.createPage || e.filled) &&
            !!nameKey(e) &&
            nameKey(e) === nameKey(entity)
        );
  return same ? picked.map((e) => (e === same ? entity : e)) : [...picked, entity];
};

/** The field's entity type: its `entityManifest` reference, or an inline manifest's id */
const entityManifestOf = (field: PostField): string | undefined => {
  const type = (field.input as WikiEntityConfig | undefined)?.entityManifest;
  return typeof type === 'object' ? type?.id : type;
};

/**
 * The pages filled in in other pickers of the same entity type in this form (`filled`), to pick
 * here too (a brewery added in Breweries, offered in Brewed at, #668); those whose name contains
 * `query`, without those picked here already. Picked here, the same page is created once.
 */
export function plannedEntities(
  manifest: NostrPostManifest | undefined,
  formData: Record<string, unknown> | undefined,
  field: PostField,
  query: string
): WikiEntityData[] {
  const type = entityManifestOf(field);
  if (!manifest || !formData || !type) return [];
  const here = new Set(pickedEntities(formData[field.id]).map(nameKey));
  const wanted = query.trim().toLowerCase();
  const found = manifest.fields
    .filter((f) => f.id !== field.id && f.uiPlugin === field.uiPlugin)
    .filter((f) => entityManifestOf(f) === type)
    .flatMap((f) => pickedEntities(formData[f.id]))
    .filter(
      (e) => e.filled && createsPage(e) && nameKey(e).includes(wanted) && !here.has(nameKey(e))
    );
  return found.filter((e, i) => found.findIndex((o) => nameKey(o) === nameKey(e)) === i);
}
