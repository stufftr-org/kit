/**
 * @stufftr/posts - Places, people, pages and dates in update comments (ADR-0030): a value that is
 * several tags as one line of text, with links other apps can open, and the event with the value
 * of such a line. A list's items are separated by `; `.
 */

import { parseAddress } from '@stufftr/core/nostr/address';
import type { DisplayableEvent } from '@stufftr/core/nostr/event';
import { decodeNaddr, decodeProfile, encodeNaddr, encodeNpub } from '@stufftr/core/nostr/nip19';
import { fieldParts } from '@stufftr/manifest/coordinator';
import { applyFieldChange, fieldChange } from '@stufftr/manifest/fieldChange';
import { isGroupField } from '@stufftr/manifest/groupFields';
import { itemOfText, textOfItem } from '@stufftr/manifest/itemText';
import {
  entityFromAddress,
  entityFromName,
  namedRef,
  refAddress,
} from '@stufftr/manifest/refValues';
import { linksPages, thingOf } from '@stufftr/manifest/things';
import type { NostrPostManifest, PostField } from '@stufftr/manifest/types';
import { baseType, isListField, listValue } from '@stufftr/manifest/valueSchema';
import { pluginCells } from '@stufftr/plugins/cells';
import { getField } from '@stufftr/plugins/fields';
import { pluginTags } from './fieldTags';

/** The types of values that are several tags: a place, a page, people, a date with its end */
const LINKED_TYPES = new Set(['geo', 'ref', 'profile', 'date']);

/** Says that the field has no value any more */
export const NO_VALUE = '-';

/** Whether an update comment for an event of `kind` says the field's value with links */
export const isLinkedField = (field: PostField, kind: number): boolean =>
  !isGroupField(field) &&
  LINKED_TYPES.has(baseType(field.type)) &&
  field.mapTo.some((target) => target.kind === kind && target.target === 'tag');

const linkedFields = (manifest: NostrPostManifest, kind: number): PostField[] =>
  manifest.fields.filter((field) => !field.attachTo && isLinkedField(field, kind));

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

type Person = { pubkey: string; relay?: string; role?: string };

const itemsOf = (value: unknown): unknown[] =>
  listValue(value).filter((item) => item !== undefined && item !== null && item !== '');

/** Whether a field's item is written as a page or entity: also a venue in a role with only its page */
const isPageItem = (field: PostField, value: unknown): boolean =>
  baseType(field.type) === 'ref' ||
  (linksPages(field) &&
    !!refAddress(value) &&
    thingOf(value, field, pluginCells)?.ids.length === 0);

const NOSTR = 'nostr:';

function pageText(value: unknown): string {
  const ids = (value as { externalIds?: unknown } | null)?.externalIds;
  const links = Array.isArray(ids) ? ids.map(String) : [];
  const address = refAddress(value);
  const naddr = address ? encodeNaddr(address) : undefined;
  if (naddr) return textOfItem({ name: '', ids: [`${NOSTR}${naddr}`, ...links] });
  const named = namedRef(value);
  return named ? textOfItem({ name: named.name, ids: links }) : '';
}

function pageOfText(text: string): unknown {
  const { name, ids } = itemOfText(text);
  const page = ids.find((id) => id.startsWith(NOSTR));
  const links = ids.filter((id) => id !== page);
  const address = page ? decodeNaddr(page.slice(NOSTR.length)) : undefined;
  if (address?.startsWith('30818:')) return { ...entityFromAddress(address), externalIds: links };
  return name && !page ? entityFromName({ name, links }) : undefined;
}

const PERSON = /^(?:nostr:)?(n(?:pub|profile)1[02-9ac-hj-np-z]+)(?:\s*\(([^()]+)\))?$/i;

const personText = (value: unknown): string => {
  const { pubkey = '', role } = value as Partial<Person>;
  const npub = encodeNpub(pubkey);
  if (!npub) return '';
  return `${NOSTR}${npub}${role ? ` (${role.replace(/[();\s]+/g, ' ').trim()})` : ''}`;
};

/** The person, with the relay hint the post has for them */
function personOfText(text: string, current: unknown): Person | undefined {
  const [, entity = '', role] = text.trim().match(PERSON) ?? [];
  const found = decodeProfile(entity.toLowerCase());
  if (!found) return undefined;
  const known = (itemsOf(current) as Person[]).find((p) => p.pubkey === found.pubkey);
  const relay = found.relays[0] ?? known?.relay;
  return { pubkey: found.pubkey, ...(relay ? { relay } : {}), ...(role ? { role } : {}) };
}

function itemText(field: PostField, value: unknown): string {
  if (isPageItem(field, value)) return pageText(value);
  if (baseType(field.type) === 'profile') return personText(value);
  const plugin = getField(field.uiPlugin);
  return plugin?.updateText?.(value, field) ?? plugin?.serializeValue?.(value, field) ?? '';
}

function readItem(field: PostField, text: string, current: unknown): unknown {
  const { name, ids } = itemOfText(text);
  const isPage = !name && ids.length === 1 && !!ids[0]?.startsWith(NOSTR);
  if (baseType(field.type) === 'ref' || (linksPages(field) && isPage)) return pageOfText(text);
  if (baseType(field.type) === 'profile') return personOfText(text, current);
  const plugin = getField(field.uiPlugin);
  return plugin?.readUpdateText
    ? plugin.readUpdateText(text, field, current)
    : plugin?.deserializeValue?.(text, field);
}

/** A linked field's value as text; '' for none */
export const linkedText = (field: PostField, value: unknown): string =>
  itemsOf(value)
    .map((item) => itemText(field, item))
    .filter(Boolean)
    .join('; ');

/** The value of a linked field's text; undefined when a part of it can't be read */
function valueOfText(field: PostField, text: string, current: unknown): unknown[] | undefined {
  if (text.trim() === NO_VALUE) return [];
  const items = text
    .split(';')
    .filter((part) => part.trim())
    .map((part) => readItem(field, part.trim(), current));
  return items.includes(undefined) ? undefined : items;
}

/** An event with a linked field changed, and the field's new value */
export interface LinkedChange {
  event: DisplayableEvent;
  value: unknown[];
}

/**
 * The event with the value of an update comment's line; undefined for a field that isn't a linked
 * one. A line that can't be read changes nothing. A tag another field still writes stays (a
 * venue's id, when the performers change). `values`: the event's (`extractPrefillFromEvent`)
 */
export function changeLinked(
  event: DisplayableEvent,
  manifest: NostrPostManifest,
  fieldId: string,
  text: string,
  values: Record<string, unknown>
): LinkedChange | undefined {
  const fields = linkedFields(manifest, event.kind);
  const field = fields.find((f) => f.id === fieldId);
  if (!field) return undefined;
  const items = valueOfText(field, text, values[fieldId]);
  if (!items) return { event, value: [] };
  const others = fields.flatMap((other) =>
    other.id === fieldId
      ? []
      : partsOf(manifest, event.kind, other, ownValue(values[other.id])).tags
  );
  const parts = (value: unknown) => {
    const { tags, lines } = partsOf(manifest, event.kind, field, value);
    const own = tags.filter(([n, v]) => !others.some(([name, id]) => n === name && v === id));
    return { tags: own, lines };
  };
  const value = isListField(field) ? items : items[0];
  const change = fieldChange(event, parts(values[fieldId]), parts(value));
  return { event: change ? applyFieldChange(event, change) : event, value: items };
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

/** A linked field's value in words: "Slayer, Kreator" */
export function linkedInWords(field: PostField, value: unknown, names?: UpdateNames): string {
  const items = itemsOf(value);
  if (items.length === 0) return '–';
  if (baseType(field.type) === 'profile')
    return items.flatMap((v) => personInWords(v, names)).join(', ');
  const plugin = getField(field.uiPlugin);
  return items
    .flatMap((v) =>
      isPageItem(field, v) ? pageInWords(v, names) : (plugin?.formatValue?.(v) ?? '')
    )
    .join(', ');
}
