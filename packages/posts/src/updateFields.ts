/**
 * @stufftr/posts - Changes of places, people, pages and dates in update comments (ADR-0030): what
 * one line of text can't say. The comment has the field's changed tags (`@stufftr/manifest/updateTags`)
 * and says the new value in words, for other apps.
 */

import { parseAddress } from '@stufftr/core/nostr/address';
import type { DisplayableEvent } from '@stufftr/core/nostr/event';
import { encodeNpub } from '@stufftr/core/nostr/nip19';
import { fieldParts } from '@stufftr/manifest/coordinator';
import { isGroupField } from '@stufftr/manifest/groupFields';
import { fieldLabel } from '@stufftr/manifest/manifest';
import { namedRef, refAddress } from '@stufftr/manifest/refValues';
import type { NostrPostManifest, PostField } from '@stufftr/manifest/types';
import { applyUpdateTags, type FieldChange, fieldChange } from '@stufftr/manifest/updateTags';
import { baseType } from '@stufftr/manifest/valueSchema';
import { getField } from '@stufftr/plugins/fields';
import { pluginTags } from './fieldTags';

/** The types of values that are several tags: a place, a page, people, a date with its end */
const TAG_TYPES = new Set(['geo', 'ref', 'profile', 'date']);

/** Whether an update comment for an event of `kind` changes the field by its tags */
export const changesByTags = (field: PostField, kind: number): boolean =>
  !isGroupField(field) &&
  TAG_TYPES.has(baseType(field.type)) &&
  field.mapTo.some((target) => target.kind === kind && target.target === 'tag');

/** The fields changed by their tags */
const tagFields = (manifest: NostrPostManifest, kind: number): PostField[] =>
  manifest.fields.filter((field) => !field.attachTo && changesByTags(field, kind));

const partsOf = (manifest: NostrPostManifest, kind: number, field: PostField, value: unknown) => {
  const { tags, lines } = fieldParts(manifest, kind, field.id, value, pluginTags);
  const linked =
    value === undefined ? [] : (getField(field.uiPlugin)?.linkTags?.(value, field) ?? []);
  return { tags: [...tags, ...linked], lines };
};

/**
 * A value without the nameless entry that keeps an event's other `i` tags for editing (`otherLinks`
 * of `postRoles`): those needn't be the field's
 */
const ownValue = (value: unknown): unknown =>
  Array.isArray(value)
    ? value.filter((v) => !(v as { unlinked?: boolean } | null)?.unlinked || namedRef(v))
    : value;

/**
 * What changed of the fields changed by their tags, between two forms of a post's values. A tag
 * another field still writes stays (a venue's id, when the performers change)
 */
export function fieldChanges(
  event: DisplayableEvent,
  manifest: NostrPostManifest,
  values: Record<string, unknown>,
  original: Record<string, unknown>
): FieldChange[] {
  const fields = tagFields(manifest, event.kind);
  const written = fields.map((field) => ({
    field,
    tags: partsOf(manifest, event.kind, field, ownValue(values[field.id])).tags,
  }));
  return fields.flatMap((field) => {
    const others = written.flatMap((other) => (other.field === field ? [] : other.tags));
    const parts = (from: Record<string, unknown>) => {
      const { tags, lines } = partsOf(manifest, event.kind, field, from[field.id]);
      const own = tags.filter(
        ([n, v]) => !others.some(([name, value]) => n === name && v === value)
      );
      return { tags: own, lines };
    };
    return fieldChange(event, field.id, parts(original), parts(values)) ?? [];
  });
}

/** Names of pages by address and of people by pubkey (`loadUpdateNames`) */
export type UpdateNames = ReadonlyMap<string, string>;

/** A linked page's name: the one known, else the one picked, else its address as words */
const pageInWords = (value: unknown, names?: UpdateNames): string[] => {
  const address = refAddress(value);
  const named = namedRef(value);
  if (!address) return named ? [named.name] : [];
  const { displayName } = (typeof value === 'object' ? value : {}) as { displayName?: string };
  const known = names?.get(address) || displayName;
  return [known || (parseAddress(address)?.d ?? '').replace(/-/g, ' ')];
};

/** A person's name, else a mention (`nostr:npub1…`), which other apps show as their name */
const personInWords = (value: unknown, names?: UpdateNames): string[] => {
  const { pubkey, role } = (value ?? {}) as { pubkey?: string; role?: string };
  if (!pubkey) return [];
  const name = names?.get(pubkey) ?? `nostr:${encodeNpub(pubkey) ?? pubkey}`;
  return [role ? `${name} (${role})` : name];
};

/** A field's value in words, for those changed by their tags; '' for none */
function valueInWords(field: PostField, value: unknown, names?: UpdateNames): string {
  const items = (Array.isArray(value) ? value : [value]).filter(
    (v) => v !== undefined && v !== null
  );
  if (items.length === 0) return '';
  const type = baseType(field.type);
  if (type === 'ref') return items.flatMap((v) => pageInWords(v, names)).join(', ');
  if (type === 'profile') return items.flatMap((v) => personInWords(v, names)).join(', ');
  return getField(field.uiPlugin)?.formatValue?.(value) ?? '';
}

/** The changes as lines to read, in the post's words: "Performers: Slayer, Kreator" */
export const changesInWords = (
  manifest: NostrPostManifest,
  changes: readonly FieldChange[],
  values: Record<string, unknown>
): string[] =>
  changes.flatMap(({ fieldId }) => {
    const field = manifest.fields.find((f) => f.id === fieldId);
    return field ? [`${fieldLabel(field)}: ${valueInWords(field, values[fieldId]) || '–'}`] : [];
  });

/**
 * The fields an update comment's tags change, with their new value in words, from the values the
 * event has before and after: what it does, not what it says it does
 */
export function changedByTags(
  event: DisplayableEvent,
  manifest: NostrPostManifest,
  tags: readonly string[][],
  read: (event: DisplayableEvent) => Record<string, unknown>,
  names?: UpdateNames
): { fieldId: string; rawValue: string }[] {
  const changed = applyUpdateTags(event, manifest, tags);
  if (changed === event) return [];
  const [before, after] = [read(event), read(changed)];
  return tagFields(manifest, event.kind).flatMap((field) => {
    const [was, is] = [before, after].map((values) => valueInWords(field, values[field.id], names));
    return was === is ? [] : [{ fieldId: field.id, rawValue: is || '–' }];
  });
}
