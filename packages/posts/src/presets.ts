/**
 * Post presets (#427): a post's setup saved under a name, picked e.g. when something is shared
 * into the app: its post type (a manifest: published, built in, or JSON never published) and
 * `StrPost`'s properties (`composer`): values filled in first (`prefill`: hashtags, links, a
 * venue), fixed fields, relays, "Upload later"… Posts link the post type itself: the preset is
 * never a manifest of its own. Kept in a `SettingsStore`, one setting per preset, so they stay on
 * the device or sync between the user's devices, as the user chooses (`PRESET_STORES`; the last
 * write wins per preset). `@stufftr/web` applies them (`applyPreset`) and makes the form of a
 * post's options (`postOptionsManifest`).
 */

import { isObject } from '@stufftr/core/helpers/json';
import { fail, ok, type Result } from '@stufftr/core/helpers/result';
import { isEmptyValue } from '@stufftr/core/helpers/values';
import {
  type RegisteredStores,
  registerStores,
  type SettingsStore,
  type SettingValue,
} from '@stufftr/local';
import { type Envelope, isEnvelope } from '@stufftr/manifest/envelope';
import type { NostrPostManifest, PostField } from '@stufftr/manifest/types';

/** The manifest a preset posts with: a published one's address, a built-in id, or its JSON */
/** A preset's post type: an address, an id, or its JSON (an envelope: a flat manifest has no body) */
export type PresetManifest = { address: string } | { id: string } | { json: Envelope };

export interface PostPreset {
  /** Stable across devices: made once, when the preset is created */
  id: string;
  name: string;
  /** None: a plain note (kind 1) */
  manifest?: PresetManifest;
  /**
   * The composer's attributes, by property name (`relays`, `readonlyFields`, `uploadLater`…);
   * `prefill`: the field values filled in before the shared content
   */
  composer: Record<string, unknown>;
  /** Unix seconds */
  createdAt: number;
  updatedAt: number;
}

/** Where presets are kept in a settings store; also what `PRESET_STORES` covers */
export const PRESET_PREFIX = 'stufftr:preset:';
/** The preset used last (picked first next time) */
export const LAST_PRESET_SETTING = 'stufftr:preset-last';

const now = () => Math.floor(Date.now() / 1000);
const newId = () =>
  globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}${Math.random().toString(36)}`;

const isManifest = (value: unknown): value is PresetManifest =>
  isObject(value) &&
  ((typeof value.address === 'string' && value.address.length > 0) ||
    (typeof value.id === 'string' && value.id.length > 0) ||
    isEnvelope(value.json));

/** A preset, if `value` is one (as kept, or from another device) */
export function validatePreset(value: unknown): Result<PostPreset> {
  if (!isObject(value)) return fail('A preset is an object');
  if (typeof value.id !== 'string' || !value.id) return fail('A preset needs an id');
  if (typeof value.name !== 'string' || !value.name.trim()) return fail('A preset needs a name');
  if (value.manifest !== undefined && !isManifest(value.manifest)) {
    // A flat manifest has no body to draw (review 6472229869)
    return fail("Its post type is an address, an id, or a post type's JSON with its body");
  }
  if (!isObject(value.composer)) return fail('Its composer options are an object');
  if (value.composer.prefill !== undefined && !isObject(value.composer.prefill)) {
    return fail('Its values (prefill) are an object of field values');
  }
  if (typeof value.createdAt !== 'number' || typeof value.updatedAt !== 'number') {
    return fail('A preset needs its dates');
  }
  return ok(value as unknown as PostPreset);
}

/** A new preset (a new id) */
export const newPreset = (
  name: string,
  from: Partial<Pick<PostPreset, 'manifest' | 'composer'>> = {}
): PostPreset => ({
  id: newId(),
  name: name.trim(),
  ...(from.manifest ? { manifest: from.manifest } : {}),
  composer: from.composer ?? {},
  createdAt: now(),
  updatedAt: now(),
});

/** A copy under another name (a new id) */
export const duplicatePreset = (preset: PostPreset, name: string): PostPreset =>
  newPreset(name, preset);

/**
 * "Save as preset" from a form: its values as `prefill`, without the ones that came from a share
 * (they change each time) or are empty; `composer`: its other attributes
 */
export function presetFromForm(
  name: string,
  formData: Record<string, unknown>,
  options: { manifest?: PresetManifest; composer?: Record<string, unknown>; skip?: string[] } = {}
): PostPreset {
  const skip = new Set(options.skip ?? []);
  const values = Object.fromEntries(
    Object.entries(formData).filter(
      ([field, value]) =>
        !skip.has(field) &&
        value !== undefined &&
        value !== null &&
        value !== '' &&
        !(Array.isArray(value) && value.length === 0)
    )
  );
  return newPreset(name, {
    manifest: options.manifest,
    composer: { ...options.composer, prefill: values },
  });
}

/** What was shared into the app, for a form: text and a link */
export interface SharedContent {
  text?: string;
  url?: string;
}

/** A field's `sources` (provider → source key), as the loader gives them in its input */
const sourcesOf = (field: PostField): Record<string, unknown> => {
  const sources = field.input?.sources;
  return typeof sources === 'object' && sources !== null
    ? (sources as Record<string, unknown>)
    : {};
};

/**
 * The fields shared content goes in: those whose `sources` say `share: 'text'` / `'url'` (#698);
 * without a text field, `content`. The url goes with the text when no field
 * takes it.
 */
export function sharedFormData(
  manifest: Pick<NostrPostManifest, 'fields'> | undefined,
  shared: SharedContent
): Record<string, unknown> {
  const fields = manifest?.fields ?? [];
  const marked = (kind: 'text' | 'url') =>
    fields.find((field) => sourcesOf(field).share === kind)?.id;
  const hasContent = fields.length === 0 || fields.some((field) => field.id === 'content');
  const textField = marked('text') ?? (hasContent ? 'content' : undefined);
  const urlField = marked('url');
  // No field for the link: it goes with the text, unless the text has it already
  const urlInText = !urlField && shared.url && !shared.text?.includes(shared.url);
  const text = [shared.text, urlInText ? shared.url : undefined].filter(Boolean).join('\n');
  return {
    ...(textField && text ? { [textField]: text } : {}),
    ...(urlField && shared.url ? { [urlField]: shared.url } : {}),
  };
}

/**
 * A form's starting values: the preset's values, then the shared content, then the user's edits
 * (each wins over the one before, empty ones don't)
 */
export function presetFormData(
  preset: Pick<PostPreset, 'composer'> | undefined,
  shared: Record<string, unknown> = {},
  edits: Record<string, unknown> = {}
): Record<string, unknown> {
  const prefill = preset?.composer.prefill;
  const merged: Record<string, unknown> = { ...(isObject(prefill) ? prefill : {}) };
  for (const layer of [shared, edits]) {
    for (const [field, value] of Object.entries(layer))
      if (!isEmptyValue(value)) merged[field] = value;
  }
  return merged;
}

export interface PresetStore {
  /** By name */
  list: () => Promise<PostPreset[]>;
  get: (id: string) => Promise<PostPreset | undefined>;
  /** Saves it (its `updatedAt` set now) */
  put: (preset: PostPreset) => Promise<Result<PostPreset>>;
  remove: (id: string) => Promise<void>;
  /** The preset used last, and remembering it */
  last: () => Promise<PostPreset | undefined>;
  setLast: (id: string) => Promise<void>;
  subscribe: (listener: () => void) => () => void;
}

/**
 * Presets kept in a settings store, one setting each (`PRESET_PREFIX` + id): `localStorageSettings`
 * keeps them on the device, `startEvolustrSync().settings` syncs them
 */
export function settingsPresetStore(settings: SettingsStore): PresetStore {
  registerStores(PRESET_STORES);
  const get = async (id: string) => {
    const found = validatePreset(await settings.get(PRESET_PREFIX + id));
    return found.success ? found.data : undefined;
  };
  return {
    list: async () =>
      Object.entries(await settings.all())
        .filter(([name]) => name.startsWith(PRESET_PREFIX))
        .map(([, value]) => validatePreset(value))
        .flatMap((found) => (found.success ? [found.data] : []))
        .sort((a, b) => a.name.localeCompare(b.name)),
    get,
    put: async (preset) => {
      const saved = { ...preset, updatedAt: now() };
      const valid = validatePreset(saved);
      if (!valid.success) return valid;
      const stored = await settings.set(
        PRESET_PREFIX + preset.id,
        saved as unknown as SettingValue
      );
      return stored.success ? ok(saved) : fail(stored.error);
    },
    remove: (id) => settings.remove(PRESET_PREFIX + id),
    last: async () => {
      const id = await settings.get(LAST_PRESET_SETTING);
      return typeof id === 'string' ? get(id) : undefined;
    },
    setLast: async (id) => {
      await settings.set(LAST_PRESET_SETTING, id);
    },
    subscribe: (listener) => settings.subscribe(listener),
  };
}

/** Presets as data the user chooses the place of (ADR-0033) */
export const PRESET_STORES: RegisteredStores = {
  id: 'presets',
  label: 'Post presets',
  stores: {
    path: 'presets',
    data: {
      presets: {
        label: 'Saved presets',
        default: 'private',
        max: 'private',
        merge: 'newest',
        text: true,
      },
    },
  },
  setting: (name) =>
    name.startsWith(PRESET_PREFIX) || name === LAST_PRESET_SETTING
      ? { path: 'presets', data: 'presets' }
      : undefined,
};
