/**
 * @stufftr/list - the list field (`uiPlugin: "list"`)
 *
 * A field of a post manifest where the author picks lists; once the post is published,
 * its `list-save` field action saves to them what the field named by `input?.saveField` holds (the
 * wiki page of the review's venue, which the venue field may just have created, or without one the
 * id its field plugin keeps it by), or without it the post itself. Nothing is added to the post's events.
 * With a hooks-only publish format (`kinds: []`) a manifest only saves, e.g. a place.
 *
 * The lists offered first: the saved entity's manifest's `lists`, or without
 * `saveField` the post manifest's own.
 */

import { type ManifestReference, resolveManifestRef } from '@stufftr/manifest/registered';
import { thingOf } from '@stufftr/manifest/things';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import type { PublishEvent, PublishStepAction } from '@stufftr/plugins/actions';
import { getField, loadField } from '@stufftr/plugins/fields';
import type { ExternalId, FieldPlugin, PostField } from '@stufftr/plugins/types';
import {
  entityItems,
  itemForEvent,
  type ListPreset,
  listAddress,
  listAtAddress,
  manifestListPresets,
} from './core';
import { listInput } from './input';
import { fetchItemPages } from './itemPages';
import { addItemsToList, createList } from './lists';
import { BOOKMARK_SET_KIND, BOOKMARKS_KIND, type ListItem } from './types';

/** A list the field saves to: one by address (the user's, or a preset), or a new one */
export interface ListChoice {
  address?: string;
  title?: string;
}

const NEW = 'new:';

/** The field's value: list addresses, and `new:<title>` for lists to create */
export const choiceValue = (choice: ListChoice): string =>
  choice.address ?? `${NEW}${choice.title ?? ''}`;

export const listChoices = (value: unknown): ListChoice[] =>
  (Array.isArray(value) ? value : [])
    .filter((v): v is string => typeof v === 'string' && v.length > 0)
    .map((v) => (v.startsWith(NEW) ? { title: v.slice(NEW.length) } : { address: v }));

/**
 * The lists to offer first: the entity manifest of `input?.saveField` (a venue field's
 * `wikiEntity`, a picker's `entityManifest`), resolved by `@stufftr/wiki`; without
 * `saveField`, the post manifest's own
 */
export async function fieldPresets(
  field: PostField | null,
  manifest: NostrPostManifest | undefined
): Promise<ListPreset[]> {
  const saveField = field?.input?.saveField;
  if (typeof saveField !== 'string') return manifestListPresets(manifest);
  const target = manifest?.fields.find((f) => f.id === saveField);
  const ref = target?.input?.wikiEntity ?? target?.input?.entityManifest;
  if (!ref) return [];
  return manifestListPresets(
    await resolveManifestRef(ref as ManifestReference).catch(() => undefined)
  );
}

/** What `saveField` holds, as list items; its field plugin (`uiPlugin` in `manifest`) knows its ids, an entity has its own */
function savedItems(
  saveField: string,
  formData: Record<string, unknown>,
  manifest: NostrPostManifest | undefined
): ListItem[] {
  const field = manifest?.fields.find((f) => f.id === saveField);
  if (!field) return entityItems(formData[saveField]);
  const entityIds = (value: unknown): ExternalId | undefined => {
    const [first, ...others] = thingOf(value, field)?.ids ?? [];
    return first && { ...first, ...(others.length ? { others } : {}) };
  };
  return entityItems(formData[saveField], getField(field.uiPlugin)?.ids?.of ?? entityIds);
}

/** What the field saves: what `input?.saveField` holds, else the post's first event */
export function itemsToSave(
  field: PostField,
  ctx: {
    formData: Record<string, unknown>;
    events: Array<Parameters<typeof itemForEvent>[0]>;
    /** The post's manifest: without it, only wiki pages are found in `saveField` */
    manifest?: NostrPostManifest;
  }
): ListItem[] {
  const saveField = field.input?.saveField;
  if (typeof saveField === 'string') {
    return savedItems(saveField, ctx.formData, ctx.manifest);
  }
  const item = ctx.events[0] && itemForEvent(ctx.events[0]);
  return item ? [item] : [];
}

/** A choice's name: its title, a preset's label (`presets`, for `pubkey`), else its address */
export const choiceName = (
  choice: ListChoice,
  options: { presets?: ListPreset[]; pubkey?: string } = {}
): string =>
  choice.title ??
  options.presets?.find(
    (p) =>
      options.pubkey && listAddress(BOOKMARK_SET_KIND, options.pubkey, p.dTag) === choice.address
  )?.label ??
  choice.address ??
  '';

/**
 * Ticked lists that can't be saved to (#691): `input?.saveField`'s value has nothing to save yet
 * (neither a page nor an id); none when there is something, or nothing is ticked
 */
export function unsavable(
  field: PostField,
  value: unknown,
  formData: Record<string, unknown>,
  manifest?: NostrPostManifest
) {
  const saveField = field.input?.saveField;
  if (typeof saveField !== 'string' || listChoices(value).length === 0) return false;
  return savedItems(saveField, formData, manifest).length === 0;
}

/**
 * Save `items` to every choice; throws with what failed. A preset list the user hasn't
 * got yet is created with the preset's title (`presets`, for `pubkey`).
 */
export async function saveToChoices(
  choices: ListChoice[],
  items: ListItem[],
  options: {
    relays?: string[];
    presets?: ListPreset[];
    pubkey?: string;
    publish?: PublishEvent;
  } = {}
): Promise<void> {
  if (items.length === 0 || choices.length === 0) return;
  // It may be in the list by another id, or by its page
  const pages = await fetchItemPages(items, options.relays);
  const failed: string[] = [];
  for (const choice of choices) {
    const list = choice.address ? listAtAddress(choice.address, choiceName(choice, options)) : null;
    const result = list
      ? await addItemsToList(list, items, { ...options, pages })
      : await createList({ title: choice.title ?? '', items }, { ...options, pages });
    if (!result.success) failed.push(`${choice.title ?? choice.address}: ${result.error.message}`);
  }
  if (failed.length > 0) throw new Error(`Saving to lists failed (${failed.join('; ')})`);
}

/**
 * A list field for a manifest: saves the entity of `saveField` (a venue, a picked beer),
 * or without it the post, to the lists the author ticks. The input explains itself, so
 * the field needs only a label.
 */
export const listField = (options: {
  saveField?: string;
  label: string;
  id?: string;
  required?: boolean;
}): PostField => ({
  id: options.id ?? `${options.saveField ?? 'post'}_lists`,
  type: 'string[]',
  uiPlugin: 'list',
  // Nothing goes into the post (serializeValue is ''); a mapping is required, though
  mapTo: [{ kind: 1, target: 'tag', tagName: 'lists' }],
  required: options.required,
  metadata: { label: options.label },
  ...(options.saveField ? { input: { saveField: options.saveField } } : {}),
});

export const listFieldPlugin: FieldPlugin = {
  input: listInput,
  id: 'list',
  type: 'string[]',
  // The lists aren't part of the post
  serializeValue: () => '',
  formatValue: (value) =>
    listChoices(value)
      .map((c) => c.title ?? c.address)
      .join(', '),
};

/**
 * The list field's field action (#598): once the post is published, saves to the lists the
 * author picked what `input.saveField` holds (e.g. the review's venue: its page, which the venue
 * field may just have created, else its id), or without it the post itself
 */
export const listSaveAction: PublishStepAction = {
  id: 'list-save',
  label: 'Save to lists',
  field: 'list',
  trigger: 'afterPublish',
  output: { events: [{ kind: BOOKMARK_SET_KIND, requiredTags: ['d'] }, { kind: BOOKMARKS_KIND }] },
  run: async ({ value, field, manifest, formData, events = [], pubkey, publish }) => {
    if (!field) return undefined;
    const relays = field.input?.relays;
    const presets = await fieldPresets(field, manifest);
    const choices = listChoices(value);
    const plugin = manifest?.fields.find((f) => f.id === field.input?.saveField)?.uiPlugin;
    if (plugin) await loadField(plugin).catch(() => undefined);
    const items = itemsToSave(field, { formData, events, manifest });
    // Never skipped silently: the post says which lists it couldn't save to (#691)
    if (items.length === 0 && choices.length > 0) {
      const names = choices.map((choice) => choiceName(choice, { presets, pubkey }));
      const saveField = field.input?.saveField;
      const what = manifest?.fields.find((f) => f.id === saveField)?.metadata?.label;
      // Without `saveField` the post is saved: a format that only runs its actions publishes none
      const why =
        typeof saveField === 'string'
          ? `${what ? `the ${what.toLowerCase()}` : 'it'} has no page and no id`
          : 'no post was published';
      throw new Error(`Not saved to ${names.join(', ')}: ${why}`);
    }
    await saveToChoices(choices, items, {
      relays: Array.isArray(relays) ? (relays as string[]) : undefined,
      presets,
      pubkey,
      publish,
    });
    return undefined;
  },
};
