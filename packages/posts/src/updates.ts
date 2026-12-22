/**
 * @stufftr/posts - Editing a post with update comments: its values as form data
 * (`extractPrefillFromEvent`), the update comment for changed values
 * (`formatPrefillAsUpdateComment`), and the updates applied to it (`appliedUpdates`).
 * Parsing and applying update comments is `@stufftr/core/eventUpdates`.
 */

import { isCommentKind } from '@stufftr/core/nostr/comments';
import type { DisplayableEvent } from '@stufftr/core/nostr/event';
import { urlMediaType } from '@stufftr/core/nostr/noteContent';
import {
  isUpdateComment,
  parseUpdateComment,
  tryParseJsonObject,
} from '@stufftr/manifest/eventUpdates';
import { isGroupField } from '@stufftr/manifest/groupFields';
import { getFieldsByKind, isStructuredContentKind } from '@stufftr/manifest/manifestMappings';
import { valueAtPath } from '@stufftr/manifest/objectPath';
import { readPostRoles } from '@stufftr/manifest/postRoles';
import type { NostrPostManifest, NostrTarget, PostField } from '@stufftr/manifest/types';
import { isListField, listValue } from '@stufftr/manifest/valueSchema';
import { hasVisibilityRules, visibleManifest } from '@stufftr/manifest/visibility';
import { pluginCells } from '@stufftr/plugins/cells';
import { getField } from '@stufftr/plugins/fields';

/**
 * The field updates of the editors' update comments (`eventEditors`), one per line, in the
 * comments' order: what a view lists as applied
 */
export const appliedUpdates = (
  interactionEvents: readonly DisplayableEvent[] | undefined,
  editors: ReadonlySet<string>
): { fieldId: string; rawValue: string }[] => {
  const updates: { fieldId: string; rawValue: string }[] = [];
  for (const e of interactionEvents ?? []) {
    if (!isCommentKind(e.kind) || !editors.has(e.pubkey) || !isUpdateComment(e.content)) continue;
    for (const line of e.content.split('\n')) {
      const parsed = parseUpdateComment(line);
      if (parsed) updates.push(parsed);
    }
  }
  return updates;
};

/**
 * Serialize a single field value to a scalar string for update-comment diff lines.
 * Plugins that store objects as JSON strings go through the object path so their
 * serializeValue() can signal "not diffable" by returning ''.
 */
function serializeFieldValue(field: PostField, value: unknown): string | undefined {
  const v = typeof value === 'string' ? tryParseJsonObject(value) : value;
  if (typeof v === 'string') return v.replace(/\n/g, ' ');
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (Array.isArray(v)) return v.map(String).join(',');
  if (typeof v === 'object' && v !== null) {
    const plugin = field.uiPlugin ? getField(field.uiPlugin) : undefined;
    const s = plugin?.serializeValue?.(v, field);
    return s || undefined;
  }
  return undefined;
}

/**
 * Serialize new form values into a multi-line update-comment diff string:
 *   update:{fieldId}:{value}\n...
 * Only includes fields whose serialized new value differs from the serialized
 * original value (omits unchanged fields).  Object values (e.g. VenueData)
 * are serialized via the plugin's serializeValue. Newlines inside a value are
 * collapsed to a space so the one-field-per-line format is preserved.
 */
export function formatPrefillAsUpdateComment(
  manifest: NostrPostManifest,
  eventKind: number,
  newValues: Record<string, unknown>,
  originalValues: Record<string, unknown>
): string {
  const lines: string[] = [];

  for (const field of getFieldsByKind(manifest, eventKind, [eventKind])) {
    // Skip enrichment/attachment fields — their values are derived from other fields
    // and should not be independently diffed or emitted as update lines.
    if (field.attachTo) continue;
    // A group's rows have no one-line form
    if (isGroupField(field)) continue;
    const newSerialized = serializeFieldValue(field, newValues[field.id]);
    if (!newSerialized) continue;
    const origSerialized = serializeFieldValue(field, originalValues[field.id]) ?? '';
    if (newSerialized === origSerialized) continue;
    lines.push(`update:${field.id}:${newSerialized}`);
  }

  return lines.join('\n');
}

/** Structured content kinds (30078/30079): the JSON object keyed by field id */
const parseStructuredContent = (event: DisplayableEvent): Record<string, unknown> | undefined => {
  if (!isStructuredContentKind(event.kind) || !event.content) return undefined;
  try {
    return JSON.parse(event.content) as Record<string, unknown>;
  } catch {
    return undefined; // not valid JSON – treat as plain text
  }
};

/** A content-mapped field's value: from structured content (path or field id), else the text */
const contentValue = (
  field: PostField,
  target: NostrTarget,
  parsedContent: Record<string, unknown> | undefined,
  text: string
): unknown => {
  if (!parsedContent) return text;
  const stored = target.path ? valueAtPath(parsedContent, target.path) : parsedContent[field.id];
  // A list is stored as its one value with `maxItems: 1`, or by an older manifest (#651)
  return isListField(field) && stored !== undefined ? listValue(stored) : stored;
};

/**
 * A tag-mapped field's value: the plugin's resolveFromTags (null: none), else (also when it
 * returns undefined) one value or all of them
 */
const tagValue = (field: PostField, tagName: string, tags: string[][]): unknown => {
  const plugin = field.uiPlugin ? getField(field.uiPlugin) : undefined;
  // Plugins that aggregate multiple tags (e.g. venue: g + i + location); undefined: the default
  const resolved = plugin?.resolveFromTags?.(tags, field);
  if (resolved === null) return undefined;
  if (resolved !== undefined) return resolved;
  const values = tags.filter((t) => t[0] === tagName && t[1]).map((t) => t[1] as string);
  // A list field holds a list, also of one (#651)
  if (isListField(field) && values.length > 0) {
    return values.flatMap((raw) =>
      plugin?.deserializeValue ? listValue(plugin.deserializeValue(raw, field)) : [raw]
    );
  }
  if (values.length > 1) return values;
  const [raw] = values;
  if (raw === undefined) return undefined;
  return plugin?.deserializeValue ? plugin.deserializeValue(raw, field) : raw;
};

/** The media a field takes (`input.accept`, e.g. `image/*`); undefined: any value */
const acceptedMedia = (field: PostField): Set<string> | undefined => {
  const accept = (field.input as { accept?: unknown } | undefined)?.accept;
  if (!Array.isArray(accept) || accept.length === 0) return undefined;
  return new Set(accept.map((type) => String(type).split('/')[0] ?? ''));
};

/**
 * The tags each field reads, where fields share a tag name (a note's `r`: photos and links):
 * a field taking only some media (`accept`) reads the values that are such media (by `imeta`, else
 * by extension), the others the values none of those take (#691: a link isn't a photo)
 */
function sharedTagsOf(
  fields: readonly PostField[],
  kind: number,
  tags: string[][]
): Map<string, string[][]> {
  const byTag = new Map<string, PostField[]>();
  for (const field of fields) {
    const target = field.mapTo.find((t) => t.kind === kind);
    if (target?.target !== 'tag' || !target.tagName) continue;
    byTag.set(target.tagName, [...(byTag.get(target.tagName) ?? []), field]);
  }
  const shared = new Map<string, string[][]>();
  for (const [name, group] of byTag) {
    if (group.length < 2 || !group.some(acceptedMedia)) continue;
    const media = (tag: string[]) => urlMediaType(tag[1] ?? '', tags);
    const taken = (tag: string[]) =>
      group.some((field) => acceptedMedia(field)?.has(media(tag) ?? ''));
    for (const field of group) {
      const accepts = acceptedMedia(field);
      shared.set(
        field.id,
        tags.filter(
          (tag) => tag[0] !== name || (accepts ? accepts.has(media(tag) ?? '') : !taken(tag))
        )
      );
    }
  }
  return shared;
}

/**
 * A manifest with its visibility rules answered for the values of a post's events (the post and
 * the ones linked to it), for showing them
 */
export function manifestForEvents<T extends NostrPostManifest | undefined>(
  manifest: T,
  events: readonly DisplayableEvent[]
): T {
  if (!manifest || !hasVisibilityRules(manifest)) return manifest;
  const values = Object.assign({}, ...events.map((e) => extractPrefillFromEvent(e, manifest)));
  return visibleManifest(manifest, values) as T;
}

/**
 * Extract current field values from a Nostr event for use as composer prefill.
 * Iterates over manifest fields and reads values from event content / tags
 * according to each field's mapTo configuration.
 */
export function extractPrefillFromEvent(
  event: DisplayableEvent,
  manifest: NostrPostManifest
): Record<string, unknown> {
  const parsedContent = parseStructuredContent(event);
  // Plain-text posts: role lines (`Tasted at: nostr:naddr1…`) are their fields' values, not text
  const roles = readPostRoles(event, manifest.fields, pluginCells);
  const prefill: Record<string, unknown> = { ...roles.values };

  const fields = getFieldsByKind(manifest, event.kind, [event.kind]);
  const shared = sharedTagsOf(fields, event.kind, roles.tags);
  for (const field of fields) {
    if (field.id in roles.values) continue;
    const target = field.mapTo.find((t) => t.kind === event.kind);
    let value: unknown;
    if (target?.target === 'content') {
      value = contentValue(field, target, parsedContent, roles.text);
    } else if (target?.target === 'tag' && target.tagName) {
      value = tagValue(field, target.tagName, shared.get(field.id) ?? roles.tags);
    }
    if (value !== undefined) prefill[field.id] = value;
  }

  return prefill;
}
