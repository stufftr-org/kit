/**
 * @stufftr/posts - Editing a post with update comments: its values as form data
 * (`extractPrefillFromEvent`), the update comment for changed values
 * (`formatPrefillAsUpdateComment`), and the updates applied to it (`appliedUpdates`).
 * Parsing and applying update comments is `@stufftr/core/eventUpdates`.
 */

import { isCommentKind } from '@stufftr/core/nostr/comments';
import type { DisplayableEvent } from '@stufftr/core/nostr/event';
import {
  isUpdateEvent,
  parseScalar,
  parseUpdateComment,
  tryParseJsonObject,
} from '@stufftr/manifest/eventUpdates';
import { isGroupField } from '@stufftr/manifest/groupFields';
import { getFieldsByKind, isStructuredContentKind } from '@stufftr/manifest/manifestMappings';
import { valueAtPath } from '@stufftr/manifest/objectPath';
import { readPostRoles } from '@stufftr/manifest/postRoles';
import { entityFromAddress, refAddresses } from '@stufftr/manifest/refValues';
import type { NostrPostManifest, NostrTarget, PostField } from '@stufftr/manifest/types';
import { applyUpdateTags } from '@stufftr/manifest/updateTags';
import { baseType, isListField, listValue } from '@stufftr/manifest/valueSchema';
import { hasVisibilityRules, visibleManifest } from '@stufftr/manifest/visibility';
import { pluginCells } from '@stufftr/plugins/cells';
import { getField } from '@stufftr/plugins/fields';
import { fieldTags } from './fieldTags';
import { changedByTags, changesByTags, type UpdateNames } from './updateFields';

/** One field an update comment changes, with its new value as text */
export interface FieldUpdate {
  fieldId: string;
  rawValue: string;
}

/**
 * What an update comment changes: its text's lines, and the fields its tags change on `event`
 * (none when the event has changed since)
 */
export const fieldUpdates = (
  comment: DisplayableEvent,
  event?: DisplayableEvent,
  manifest?: NostrPostManifest,
  /** Names of the pages and people it adds (`loadUpdateNames`) */
  names?: UpdateNames
): FieldUpdate[] => [
  ...comment.content.split('\n').flatMap((line) => parseUpdateComment(line) ?? []),
  ...(event && manifest
    ? changedByTags(
        event,
        manifest,
        comment.tags,
        (e) => extractPrefillFromEvent(e, manifest),
        names
      )
    : []),
];

/**
 * The field updates of the editors' update comments (`eventEditors`), in the comments' order: what
 * a view lists as applied. Those made with tags need the post (`event`, as published) and its
 * `manifest`
 */
export const appliedUpdates = (
  interactionEvents: readonly DisplayableEvent[] | undefined,
  editors: ReadonlySet<string>,
  event?: DisplayableEvent,
  manifest?: NostrPostManifest,
  names?: UpdateNames
): FieldUpdate[] => {
  const comments = (interactionEvents ?? [])
    .filter((e) => isCommentKind(e.kind) && editors.has(e.pubkey) && isUpdateEvent(e))
    .sort((a, b) => a.created_at - b.created_at);
  const updates: FieldUpdate[] = [];
  let current = event;
  for (const comment of comments) {
    updates.push(...fieldUpdates(comment, current, manifest, names));
    if (current && manifest) current = applyUpdateTags(current, manifest, comment.tags);
  }
  return updates;
};

// Types whose lists hold objects: places, pages, people, rows
const OBJECT_TYPES = new Set(['geo', 'ref', 'profile', 'object']);

/** Whether one line of text can say the field's value: not rows, or a list of places or pages */
const fitsOneLine = (field: PostField): boolean =>
  !isGroupField(field) && !(isListField(field) && OBJECT_TYPES.has(baseType(field.type)));

/** The ids of the fields an update comment changes by its tags, not in its text */
const idsByTags = (manifest: NostrPostManifest, kind: number): Set<string> =>
  new Set(manifest.fields.filter((field) => changesByTags(field, kind)).map((field) => field.id));

/** The fields an update comment for an event of `kind` can't change, by id (#509) */
export function fieldsNotInUpdates(manifest: NostrPostManifest, kind: number): string[] {
  const byTags = idsByTags(manifest, kind);
  const said = new Set(
    getFieldsByKind(manifest, kind, [kind])
      .filter((field) => fitsOneLine(field) || byTags.has(field.id))
      .map((field) => field.id)
  );
  // An attached field's value comes from the field it is attached to
  return manifest.fields.filter((f) => !f.attachTo && !said.has(f.id)).map((f) => f.id);
}

/**
 * Serialize a single field value to a scalar string for update-comment diff lines.
 * Plugins that store objects as JSON strings go through the object path so their
 * serializeValue() can signal "not diffable" by returning ''.
 */
function serializeFieldValue(field: PostField, value: unknown): string | undefined {
  const v = typeof value === 'string' ? tryParseJsonObject(value) : value;
  if (typeof v === 'string') return v.replace(/\s*\n\s*/g, ' ');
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
 * are serialized via the plugin's serializeValue. Places, pages, people and dates in tags are not
 * in it: they change by tags (`publishUpdateComment`). Newlines inside a value are
 * collapsed to a space so the one-field-per-line format is preserved.
 */
export function formatPrefillAsUpdateComment(
  manifest: NostrPostManifest,
  eventKind: number,
  newValues: Record<string, unknown>,
  originalValues: Record<string, unknown>
): string {
  // By field: one with several mappings is said once
  const lines = new Map<string, string>();
  const byTags = idsByTags(manifest, eventKind);

  for (const field of getFieldsByKind(manifest, eventKind, [eventKind])) {
    // Skip enrichment/attachment fields — their values are derived from other fields
    // and should not be independently diffed or emitted as update lines.
    if (field.attachTo) continue;
    if (byTags.has(field.id) || !fitsOneLine(field)) continue;
    const newSerialized = serializeFieldValue(field, newValues[field.id]);
    if (!newSerialized) continue;
    const origSerialized = serializeFieldValue(field, originalValues[field.id]) ?? '';
    if (newSerialized === origSerialized) continue;
    lines.set(field.id, `update:${field.id}:${newSerialized}`);
  }

  return [...lines.values()].join('\n');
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
  // A post's text isn't a place, page or person, also where the field writes its links into it
  if (!parsedContent) return OBJECT_TYPES.has(baseType(field.type)) ? undefined : text;
  const stored = target.path ? valueAtPath(parsedContent, target.path) : parsedContent[field.id];
  // A field that only links a venue's page stores its address (`structuredContentValue`)
  if (field.input?.linkOnly === true && stored !== undefined) {
    const pages = refAddresses(stored).map(entityFromAddress);
    return pages.length === 0 ? stored : isListField(field) ? pages : pages[0];
  }
  // A list is stored as its one value with `maxItems: 1`, or by an older manifest (#651)
  return isListField(field) && stored !== undefined ? listValue(stored) : stored;
};

/**
 * A tag-mapped field's value: the plugin's resolveFromTags (null: none), else (also when it
 * returns undefined) a list's values, else the first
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
  // One value: the first, also of an event another client gave more (#752)
  const [raw] = values;
  if (raw === undefined) return undefined;
  if (plugin?.deserializeValue) return plugin.deserializeValue(raw, field);
  // A number or checkbox as the form holds it, so conditions and the form read it back (#909)
  return parseScalar(field, raw) ?? raw;
};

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
  const tagsOf = fieldTags(fields, event.kind, roles.tags);
  for (const field of fields) {
    if (field.id in roles.values) continue;
    const target = field.mapTo.find((t) => t.kind === event.kind);
    let value: unknown;
    if (target?.target === 'content') {
      value = contentValue(field, target, parsedContent, roles.text);
    } else if (target?.target === 'tag' && target.tagName && prefill[field.id] === undefined) {
      // Of several tags the first: a source's `proxy`, not the `r` others write too (#752)
      value = tagValue(field, target.tagName, tagsOf(field, target.tagName));
    }
    if (value !== undefined) prefill[field.id] = value;
  }

  return prefill;
}
