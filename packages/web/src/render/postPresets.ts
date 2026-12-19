/**
 * Post presets on `StrPost` (#427, Q19 on #698): its own properties as a form, and a preset
 * applied to a `<str-post-form>`. The options form is generated from the element's declared
 * properties (`presetOptions`), so a property added to `StrPost` shows up in every app's preset
 * form without a change there; per-post ones (its post type, reply, draft) and the page's own stay
 * out (`NOT_PRESET_OPTIONS`). A preset stores the properties by their names.
 */

import { fieldLabel } from '@stufftr/manifest/manifest';
import type { NostrPostManifest, PostField } from '@stufftr/manifest/types';
import {
  type PostPreset,
  type PresetManifest,
  presetFormData,
  type SharedContent,
  sharedFormData,
} from '@stufftr/posts';
import { StrPostForm } from './postElement';

/** The loader (json-render and Zod) loads when a preset is applied, not with the page */
const byAddress = () => import('@stufftr/render/byAddress');

/** `StrPost` properties that aren't a preset's: per post, the page's, or set otherwise */
export const NOT_PRESET_OPTIONS: ReadonlySet<string> = new Set([
  'mode',
  'postType',
  'address',
  'space',
  'dTag',
  'draftId',
  'thread',
  'editable',
  'showTags',
  'showKind',
  'linkManifest',
  'listType',
  // The reply context is part of `replyTo` and the `reply` part (Q21 on #698)
  'replyTo',
]);

/** The parts a preset may leave out of the form (`hideParts`; Q19 on #698) */
export const PRESET_PARTS = ['format', 'menu'] as const;

/** Labels for the options form; a property without one shows its name */
export const POST_OPTION_LABELS: Readonly<Record<string, { label: string; description?: string }>> =
  {
    relays: { label: 'Relays', description: 'One per line; empty: the user’s own' },
    extraTags: {
      label: 'Extra tags',
      description: 'Added to every post: tagname:value, comma separated',
    },
    drafts: { label: 'Offer “Save draft”' },
    schedule: { label: 'Offer “Publish at”' },
    uploadLater: { label: 'Offer “Upload later” for photos' },
    format: { label: 'Publish format', description: 'Its id, chosen first' },
    readonlyFields: { label: 'Fixed' },
    hideFields: { label: 'Hidden' },
    hideParts: { label: 'Hide' },
    'hideParts.format': { label: 'the publish format choice' },
    'hideParts.menu': { label: 'the ⋯ menu' },
  };

type Declared = { type?: unknown; state?: boolean; attribute?: unknown };
type OptionKind = 'boolean' | 'string' | 'number' | 'list';

const KINDS = new Map<unknown, OptionKind>([
  [undefined, 'string'],
  [String, 'string'],
  [Boolean, 'boolean'],
  [Number, 'number'],
  [Array, 'list'],
]);

/** `StrPost`'s properties a preset can set, with their kind */
export function presetOptions(): Array<{ name: string; kind: OptionKind }> {
  const declared = (StrPostForm as unknown as { elementProperties: Map<PropertyKey, Declared> })
    .elementProperties;
  return [...declared.entries()].flatMap(([key, d]) => {
    const name = String(key);
    const kind = KINDS.get(d.type);
    const skip = d.state || d.attribute === false || name.startsWith('_');
    if (skip || NOT_PRESET_OPTIONS.has(name) || !kind) return [];
    return [{ name, kind }];
  });
}

const words = (name: string) => {
  const spaced = name.replace(/([A-Z])/g, ' $1').toLowerCase();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
};

/** A field of the options form: built-in inputs (no plugin), published nowhere */
const optionField = (
  id: string,
  type: PostField['type'],
  metadata: PostField['metadata'],
  uiPlugin = ''
): PostField => ({ id, type, uiPlugin, mapTo: [], metadata });

/** Properties that list items: a checkbox per item, `<name>.<item>` */
const CHOICE_LISTS: Readonly<Record<string, (post?: NostrPostManifest) => string[][]>> = {
  readonlyFields: (post) => (post?.fields ?? []).map((field) => [field.id, fieldLabel(field)]),
  hideFields: (post) => (post?.fields ?? []).map((field) => [field.id, fieldLabel(field)]),
  hideParts: () =>
    PRESET_PARTS.map((part) => [part, POST_OPTION_LABELS[`hideParts.${part}`]?.label ?? part]),
};

const choiceFields = (name: string, post: NostrPostManifest | undefined): PostField[] => {
  const prefix = POST_OPTION_LABELS[name]?.label ?? words(name);
  return (CHOICE_LISTS[name]?.(post) ?? []).map(([item, label]) =>
    optionField(`${name}.${item}`, 'boolean', { label: `${prefix}: ${label}` })
  );
};

/**
 * `StrPost`'s options as a manifest, for `<str-post-fields>`: a checkbox for each yes/no
 * property, a text input for each text one, a list one item per line; "Fixed" and "Hidden" per
 * field of `post` (the preset's post type) and "Hide" per part
 */
export function postOptionsManifest(post?: NostrPostManifest): NostrPostManifest {
  const fields = presetOptions().flatMap(({ name, kind }): PostField[] => {
    if (CHOICE_LISTS[name]) return choiceFields(name, post);
    const known = POST_OPTION_LABELS[name];
    const metadata = { label: known?.label ?? words(name), description: known?.description };
    if (kind === 'list') return [optionField(name, 'string', metadata, 'textarea')];
    return [optionField(name, kind, metadata)];
  });
  return {
    id: 'stufftr-post-options',
    version: '1',
    linkManifest: false,
    metadata: { name: 'Post options' },
    fields,
  } as unknown as NostrPostManifest;
}

const lines = (text: unknown) =>
  typeof text === 'string'
    ? text
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
    : [];

const ticked = (value: Record<string, unknown>, name: string) =>
  Object.entries(value)
    .filter(([key, on]) => key.startsWith(`${name}.`) && on === true)
    .map(([key]) => key.slice(name.length + 1));

/** The options form's values as `StrPost` properties (what a preset keeps) */
export function postOptionsFromForm(value: Record<string, unknown>): Record<string, unknown> {
  const options: Record<string, unknown> = {};
  for (const { name, kind } of presetOptions()) {
    if (CHOICE_LISTS[name]) {
      const items = ticked(value, name);
      if (items.length) options[name] = items;
    } else if (kind === 'list') {
      if (lines(value[name]).length) options[name] = lines(value[name]);
    } else if (value[name] !== undefined && value[name] !== '') options[name] = value[name];
  }
  return options;
}

/** `StrPost` properties as the options form's values (to edit a preset) */
export function postOptionsToForm(options: Record<string, unknown>): Record<string, unknown> {
  const value: Record<string, unknown> = {};
  for (const { name, kind } of presetOptions()) {
    const option = options[name];
    if (option === undefined) continue;
    if (CHOICE_LISTS[name] && Array.isArray(option)) {
      for (const item of option) value[`${name}.${item}`] = true;
    } else if (kind === 'list' && Array.isArray(option)) value[name] = option.join('\n');
    else value[name] = option;
  }
  return value;
}

/** The post's own values of the options presets set, before the first preset (to go back) */
const originals = new WeakMap<StrPostForm, Map<string, unknown>>();

/** Sets the options a preset gives; the others back to the post's own */
const setOptions = (post: StrPostForm, options: Record<string, unknown>) => {
  const before = originals.get(post) ?? new Map<string, unknown>();
  originals.set(post, before);
  const target = post as unknown as Record<string, unknown>;
  for (const { name } of presetOptions()) {
    if (!before.has(name)) before.set(name, target[name]);
    target[name] = name in options ? options[name] : before.get(name);
  }
};

/** The post type a preset names: an address or id; its JSON registered under `key` */
async function presetPostType(
  manifest: PresetManifest | undefined,
  key: string
): Promise<string | undefined> {
  if (!manifest) return undefined;
  if ('address' in manifest) return manifest.address;
  if ('id' in manifest) return manifest.id;
  (await byAddress()).registerManifestAt(key, manifest.json);
  return key;
}

/**
 * The post type a preset's manifest names, as headless code reads it (its fields, for the
 * preset's values form); none: a kind 1 note's is the app's to give
 */
export async function presetPost(
  manifest: PresetManifest | undefined
): Promise<NostrPostManifest | undefined> {
  const ref = await presetPostType(manifest, 'stufftr-preset-edited');
  return ref ? (await (await byAddress()).loadManifestAt(ref)).post : undefined;
}

/**
 * Sets up a `StrPost` as the preset says (none: as it was, a kind 1 note): its post type, its
 * options, and a new start with the preset's values and what was shared (`shared`, into the
 * fields the post type marks, unless the preset fixes them)
 */
export async function applyPreset(
  post: StrPostForm,
  preset: PostPreset | undefined,
  shared: SharedContent = {}
): Promise<void> {
  setOptions(post, preset?.composer ?? {});
  const postType = await presetPostType(preset?.manifest, `stufftr-preset-${preset?.id}`);
  const loaded = postType ? await (await byAddress()).loadManifestAt(postType) : undefined;
  // What was shared doesn't go into the fields the preset fixes
  const fixed = new Set(post.readonlyFields ?? []);
  const fromShare = Object.entries(sharedFormData(loaded?.post, shared)).filter(
    ([id]) => !fixed.has(id)
  );
  const values = presetFormData(preset, Object.fromEntries(fromShare));
  post.postType = postType;
  post.values = values;
  post.restart(values);
}
