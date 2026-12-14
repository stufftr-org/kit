/**
 * Post presets in a composer (#427): the composer's own attributes as a form, and a preset applied
 * to a composer. The options form is generated from the composer's declared attributes
 * (`composerOptionsManifest`), so an attribute added to the composer shows up in every app's
 * preset form without a change there; per-post ones (reply targets, draft id) and the app's own
 * (`messages`, `auto-publish`) stay out (`NOT_PRESET_OPTIONS`).
 */

import { fieldLabel } from '@stufftr/manifest/manifest';
import type { NostrPostManifest, PostField } from '@stufftr/manifest/types';
import {
  type PostPreset,
  presetFormData,
  type SharedContent,
  sharedFormData,
} from '@stufftr/posts';
import { NostrPostComposer } from './composer';

/** Composer attributes that aren't a preset's: per post, the app's, or set otherwise */
export const NOT_PRESET_OPTIONS: ReadonlySet<string> = new Set([
  'manifest',
  'manifestRef',
  'prefill',
  'messages',
  'pubkey',
  'autoPublish',
  'dTag',
  'draftId',
  'replyToEventId',
  'replyToPubkey',
  'rootEventId',
  'rootPubkey',
  'rootAddress',
  'showReplyTarget',
  'editableReplyTarget',
]);

/** Attributes that list the post type's fields: a checkbox per field */
const FIELD_LISTS: Readonly<Record<string, string>> = {
  readonlyFields: 'Fixed',
  excludeFields: 'Hidden',
};

/** Labels for the options form; an attribute without one shows its name */
export const COMPOSER_OPTION_LABELS: Readonly<
  Record<string, { label: string; description?: string }>
> = {
  relays: { label: 'Relays', description: 'One per line; empty: the user’s own' },
  extraTags: {
    label: 'Extra tags',
    description: 'Added to every post: tagname:value, comma separated',
  },
  drafts: { label: 'Offer “Save draft”' },
  schedule: { label: 'Offer “Publish at”' },
  uploadLater: { label: 'Offer “Upload later” for photos' },
  defaultFormatId: { label: 'Publish format', description: 'Its id, chosen first' },
  hidePublishFormatSelector: { label: 'Hide the publish format choice' },
  hideHeader: { label: 'Hide the post type’s title' },
};

type Declared = { type?: unknown; state?: boolean; attribute?: unknown };
type OptionKind = 'boolean' | 'string' | 'number' | 'list';

const KINDS = new Map<unknown, OptionKind>([
  [Boolean, 'boolean'],
  [String, 'string'],
  [Number, 'number'],
  [Array, 'list'],
]);

/** The composer's attributes a preset can set, with their kind */
export function presetOptions(): Array<{ name: string; kind: OptionKind }> {
  const declared = (
    NostrPostComposer as unknown as { elementProperties: Map<PropertyKey, Declared> }
  ).elementProperties;
  return [...declared.entries()].flatMap(([key, d]) => {
    const name = String(key);
    const kind = KINDS.get(d.type);
    if (d.state || name.startsWith('_') || NOT_PRESET_OPTIONS.has(name) || !kind) return [];
    return [{ name, kind }];
  });
}

const words = (name: string) => {
  const spaced = name.replace(/([A-Z])/g, ' $1').toLowerCase();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
};

/** A field of the options form: the composer's own inputs (no plugin), published nowhere */
const optionField = (
  id: string,
  type: PostField['type'],
  metadata: PostField['metadata'],
  uiPlugin = ''
): PostField => ({ id, type, uiPlugin, mapTo: [], metadata });

const fieldListFields = (name: string, prefix: string, post: NostrPostManifest): PostField[] =>
  post.fields.map((field) =>
    optionField(`${name}.${field.id}`, 'boolean', { label: `${prefix}: ${fieldLabel(field)}` })
  );

/**
 * The composer's options as a manifest, for `<str-post-fields>`: a checkbox for each yes/no
 * attribute, a text input for each text one, a list one item per line; with `post` (the preset's
 * post type), "Fixed" and "Hidden" per field of it
 */
export function composerOptionsManifest(post?: NostrPostManifest): NostrPostManifest {
  const fields = presetOptions().flatMap(({ name, kind }): PostField[] => {
    const prefix = FIELD_LISTS[name];
    if (prefix) return post ? fieldListFields(name, prefix, post) : [];
    const known = COMPOSER_OPTION_LABELS[name];
    const metadata = { label: known?.label ?? words(name), description: known?.description };
    if (kind === 'list') return [optionField(name, 'string', metadata, 'textarea')];
    return [optionField(name, kind, metadata)];
  });
  return {
    id: 'stufftr-composer-options',
    version: '1',
    linkManifest: false,
    metadata: { name: 'Composer options' },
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

/** The options form's values as composer options (what a preset keeps) */
export function composerOptionsFromForm(value: Record<string, unknown>): Record<string, unknown> {
  const options: Record<string, unknown> = {};
  for (const { name, kind } of presetOptions()) {
    if (FIELD_LISTS[name]) {
      const ids = Object.entries(value)
        .filter(([key, on]) => key.startsWith(`${name}.`) && on === true)
        .map(([key]) => key.slice(name.length + 1));
      if (ids.length) options[name] = ids;
    } else if (kind === 'list') {
      if (lines(value[name]).length) options[name] = lines(value[name]);
    } else if (value[name] !== undefined && value[name] !== '') options[name] = value[name];
  }
  return options;
}

/** Composer options as the options form's values (to edit a preset) */
export function composerOptionsToForm(options: Record<string, unknown>): Record<string, unknown> {
  const value: Record<string, unknown> = {};
  for (const { name, kind } of presetOptions()) {
    const option = options[name];
    if (option === undefined) continue;
    if (FIELD_LISTS[name] && Array.isArray(option)) {
      for (const id of option) value[`${name}.${id}`] = true;
    } else if (kind === 'list' && Array.isArray(option)) value[name] = option.join('\n');
    else value[name] = option;
  }
  return value;
}

/** The composer's own values of the options presets set, before the first preset (to go back) */
const originals = new WeakMap<NostrPostComposer, Map<string, unknown>>();

/** The post type a composer takes: `manifest` (JSON) or `manifestRef` (an address or id) */
const postType = (preset: PostPreset | undefined) => {
  const manifest = preset?.manifest;
  if (!manifest) return {};
  if ('json' in manifest) return { json: manifest.json };
  return { ref: 'address' in manifest ? manifest.address : manifest.id };
};

/** Sets the options a preset gives; the others back to the composer's own */
const setOptions = (composer: NostrPostComposer, options: Record<string, unknown>) => {
  const before = originals.get(composer) ?? new Map<string, unknown>();
  originals.set(composer, before);
  const target = composer as unknown as Record<string, unknown>;
  for (const { name } of presetOptions()) {
    if (!before.has(name)) before.set(name, target[name]);
    target[name] = name in options ? options[name] : before.get(name);
  }
};

/**
 * Sets up a composer as the preset says (none: as it was): its post type, its options, and a new
 * start with the preset's values and what was shared (`shared`, into the fields the manifest
 * marks, unless the preset fixes them)
 */
export function applyPreset(
  composer: NostrPostComposer,
  preset: PostPreset | undefined,
  shared: SharedContent = {}
): void {
  setOptions(composer, preset?.composer ?? {});
  const { json, ref } = postType(preset);
  composer.manifest = json;
  composer.manifestRef = ref;
  // What was shared doesn't go into the fields the preset fixes
  const fixed = new Set(composer.readonlyFields ?? []);
  const fromShare = Object.entries(sharedFormData(json, shared)).filter(([id]) => !fixed.has(id));
  composer.restart(presetFormData(preset, Object.fromEntries(fromShare)));
}
