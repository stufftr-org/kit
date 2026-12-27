/**
 * Post presets on `StrPost` (#427, Q19 on #698): its own properties as a form, and a preset
 * applied to a `<str-post>`. The options form is generated from the element's declared
 * properties (`presetOptions`) as a contract (`postOptionsSchema`), made a form by `propsForm`
 * like any component's props (one way to make props a form, #691), so a property added to
 * `StrPost` shows up in every app's preset form without a change there; per-post ones (its post type, reply, draft) and the page's own stay
 * out (`NOT_PRESET_OPTIONS`). A preset stores the properties by their names.
 */

import { fieldLabel } from '@stufftr/manifest/manifest';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import {
  type PostPreset,
  type PresetManifest,
  presetFormData,
  type SharedContent,
  sharedFormData,
} from '@stufftr/posts';
import { fieldValues, formPropsAsFar, type PropsForm, propsForm } from '@stufftr/render/propsForm';
import { type ComposerOutboxDefaults, composerDefaults } from '../composerDefaults';
import { StrPost } from './postElement';
import { PRESET_REF } from './postManifest';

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

/** Labels for the options form (`title`, `description`); a property without one shows its name */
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
    noSimilar: { label: 'Don’t look for posts that may be the same one' },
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
  const declared = (StrPost as unknown as { elementProperties: Map<PropertyKey, Declared> })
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

/** Lists whose items are named choices: the fields of the preset's post type, the parts */
const CHOICES: Readonly<Record<string, (post?: NostrPostManifest) => [string, string][]>> = {
  readonlyFields: (post) => (post?.fields ?? []).map((field) => [field.id, fieldLabel(field)]),
  hideFields: (post) => (post?.fields ?? []).map((field) => [field.id, fieldLabel(field)]),
  hideParts: () =>
    PRESET_PARTS.map((part) => [part, POST_OPTION_LABELS[`hideParts.${part}`]?.label ?? part]),
};

const SCHEMAS: Readonly<Record<OptionKind, Record<string, unknown>>> = {
  boolean: { type: 'boolean' },
  string: { type: 'string' },
  number: { type: 'number' },
  list: { type: 'array', items: { type: 'string' } },
};

/**
 * `StrPost`'s options as a contract's `properties` (JSON Schema), read from the element's declared
 * properties: a yes/no one a boolean, a text one a string, a list a list of text, and the named
 * choices (the fields of `post`, the preset's post type, for "Fixed" and "Hidden"; the parts for
 * "Hide") as `oneOf` of `{ const, title }`
 */
export function postOptionsSchema(post?: NostrPostManifest): Record<string, unknown> {
  return Object.fromEntries(
    presetOptions().map(({ name, kind }) => {
      const known = POST_OPTION_LABELS[name];
      const choices = CHOICES[name]?.(post);
      const schema = choices
        ? {
            type: 'array',
            items: choices.length
              ? { oneOf: choices.map(([value, title]) => ({ const: value, title })) }
              : { type: 'string' },
          }
        : SCHEMAS[kind];
      // On for every composer of the page (setComposerDefaults): unticked, a preset turns it off
      const onByDefault =
        kind === 'boolean' && composerDefaults()[name as keyof ComposerOutboxDefaults] === true;
      return [
        name,
        {
          ...schema,
          title: known?.label ?? words(name),
          ...(onByDefault ? { default: true } : {}),
          ...(known?.description ? { description: known.description } : {}),
        },
      ];
    })
  );
}

/** The options form (`propsForm` of `@stufftr/render`) of `post`'s preset, with `options` in it */
export const postOptionsForm = (
  post?: NostrPostManifest,
  options: Record<string, unknown> = {}
): PropsForm => propsForm(postOptionsSchema(post), options, {}, { jsonFields: true });

/**
 * `StrPost`'s options as a manifest, for `<str-post-fields>`: the options form's post type
 * (`postOptionsForm`), a checkbox for each yes/no property, a text input for each text one, a list
 * one item per line; "Fixed" and "Hidden" choose fields of `post` and "Hide" parts
 */
export const postOptionsManifest = (post?: NostrPostManifest): NostrPostManifest => ({
  ...postOptionsForm(post).post,
  id: 'stufftr-post-options',
  linkManifest: false,
  metadata: { name: 'Post options' },
});

/** The options form's values as `StrPost` properties (what a preset keeps); unset ones left out */
export function postOptionsFromForm(
  value: Record<string, unknown>,
  post?: NostrPostManifest
): Record<string, unknown> {
  const { props } = formPropsAsFar(postOptionsForm(post), value);
  return Object.fromEntries(Object.entries(props).filter(([, option]) => option !== undefined));
}

/** `StrPost` properties as the options form's values (to edit a preset) */
export const postOptionsToForm = (
  options: Record<string, unknown>,
  post?: NostrPostManifest
): Record<string, unknown> => fieldValues(postOptionsForm(post), options);

/** The post's own values of the options presets set, before the first preset (to go back) */
const originals = new WeakMap<StrPost, Map<string, unknown>>();

/** The last `applyPreset` per post */
const applying = new WeakMap<StrPost, number>();

/** Sets the options a preset gives; the others back to the post's own */
const setOptions = (post: StrPost, options: Record<string, unknown>) => {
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
  (await import('@stufftr/manifest/lookup')).registerManifestAt(key, manifest.json);
  return key;
}

/**
 * The post type a preset's manifest names, as headless code reads it (its fields, for the
 * preset's values form); none: a kind 1 note's is the app's to give
 */
export async function presetPost(
  manifest: PresetManifest | undefined
): Promise<NostrPostManifest | undefined> {
  const ref = await presetPostType(manifest, `${PRESET_REF}edited`);
  return ref ? (await (await byAddress()).loadManifestAt(ref)).post : undefined;
}

/**
 * Sets up a `StrPost` as the preset says (none: as it was, a kind 1 note): its post type, its
 * options, and a new start with the preset's values and what was shared (`shared`, into the
 * fields the post type marks, unless the preset fixes them)
 */
export async function applyPreset(
  post: StrPost,
  preset: PostPreset | undefined,
  shared: SharedContent = {}
): Promise<void> {
  // The preset applied last wins: an earlier one still loading is dropped (review 6471440531)
  const run = (applying.get(post) ?? 0) + 1;
  applying.set(post, run);
  setOptions(post, preset?.composer ?? {});
  const postType = await presetPostType(preset?.manifest, `${PRESET_REF}${preset?.id}`);
  const loaded = postType ? await (await byAddress()).loadManifestAt(postType) : undefined;
  if (applying.get(post) !== run) return;
  // What was shared doesn't go into the fields the preset fixes
  const fixed = new Set(post.readonlyFields ?? []);
  const fromShare = Object.entries(sharedFormData(loaded?.post, shared)).filter(
    ([id]) => !fixed.has(id)
  );
  // No preset and nothing shared: no values of the app's, so an event it edits shows
  const values =
    preset || fromShare.length > 0
      ? presetFormData(preset, Object.fromEntries(fromShare))
      : undefined;
  post.postType = postType;
  post.values = values;
  post.restart(values);
}
