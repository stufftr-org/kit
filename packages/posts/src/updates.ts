/**
 * @stufftr/posts - Editing a post with update comments: its values as form data
 * (`extractPrefillFromEvent`), the update comment for changed values
 * (`formatPrefillAsUpdateComment`), and the updates applied to it (`appliedUpdates`).
 * Parsing and applying update comments is `@stufftr/core/eventUpdates`.
 */

import { isCommentKind } from '@stufftr/core/nostr/comments';
import type { DisplayableEvent } from '@stufftr/core/nostr/event';
import {
  applyUpdateCommentsToEvent,
  isUpdateComment,
  parseScalar,
  parseUpdateComment,
  tryParseJsonObject,
} from '@stufftr/manifest/eventUpdates';
import { isGroupField } from '@stufftr/manifest/groupFields';
import {
  getFieldsByKind,
  isStructuredContentKind,
  type ResolvedPostField,
} from '@stufftr/manifest/manifestMappings';
import { valueAtPath } from '@stufftr/manifest/objectPath';
import { readPostRoles } from '@stufftr/manifest/postRoles';
import { entityFromAddress, refAddress } from '@stufftr/manifest/refValues';
import type { NostrPostManifest, NostrTarget, PostField } from '@stufftr/manifest/types';
import { allowsSeveral, baseType, isListField, listValue } from '@stufftr/manifest/valueSchema';
import { hasVisibilityRules, visibleManifest } from '@stufftr/manifest/visibility';
import { pluginCells } from '@stufftr/plugins/cells';
import { getField } from '@stufftr/plugins/fields';
import { fieldTags } from './fieldTags';
import {
  changeLinked,
  isLinkedField,
  linkedInWords,
  linkedText,
  NO_VALUE,
  type UpdateNames,
} from './updateText';

/** One field an update comment changes, with its new value as text */
export interface FieldUpdate {
  fieldId: string;
  rawValue: string;
}

/**
 * An event with its update comments applied (`applyUpdateCommentsToEvent`), those that change
 * places, people, pages and dates too: the plugins read them, so the fields' must be registered
 */
export const withUpdates = <T extends DisplayableEvent>(
  event: T,
  manifest: NostrPostManifest | undefined,
  comments: readonly DisplayableEvent[] | undefined,
  /** Editors besides the event's own (`eventEditors`) */
  editors: readonly string[] = [],
  /** Ids of the suggestions the viewer chose to see applied */
  accepted: ReadonlySet<string> = new Set()
): T =>
  applyUpdateCommentsToEvent(
    event,
    manifest,
    [...(comments ?? [])],
    editors,
    accepted,
    (current, id, text) =>
      manifest &&
      changeLinked(current, manifest, id, text, extractPrefillFromEvent(current, manifest))?.event
  ) as T;

const tagKey = (event: DisplayableEvent): string =>
  event.tags
    .map((tag) => JSON.stringify(tag))
    .sort()
    .join();

/** Whether an event says the same, its tags in any order */
const isSame = (a: DisplayableEvent, b: DisplayableEvent): boolean =>
  a === b || (a.content === b.content && tagKey(a) === tagKey(b));

/**
 * What an update comment changes, line by line: with the post (`event`) and its `manifest` only
 * what the post doesn't say already, places, people and pages by their names
 */
export function fieldUpdates(
  comment: DisplayableEvent,
  event?: DisplayableEvent,
  manifest?: NostrPostManifest,
  /** Names of the pages and people it links (`loadUpdateNames`) */
  names?: UpdateNames
): FieldUpdate[] {
  const lines = comment.content.split('\n').flatMap((line) => parseUpdateComment(line) ?? []);
  if (!event || !manifest) return lines;
  const values = extractPrefillFromEvent(event, manifest);
  return lines.flatMap((update) => {
    const { fieldId, rawValue } = update;
    const linked = changeLinked(event, manifest, fieldId, rawValue, values);
    if (linked) {
      const field = manifest.fields.find((f) => f.id === fieldId);
      if (!field || isSame(linked.event, event)) return [];
      return [{ fieldId, rawValue: linkedInWords(field, linked.value, names) }];
    }
    const line = { ...comment, content: `update:${fieldId}:${rawValue}` };
    return isSame(withUpdates(event, manifest, [line], [comment.pubkey]), event) ? [] : [update];
  });
}

/**
 * The field updates of the editors' update comments (`eventEditors`), in the comments' order: what
 * a view lists as applied. `event` is the post as published
 */
export const appliedUpdates = (
  interactionEvents: readonly DisplayableEvent[] | undefined,
  editors: ReadonlySet<string>,
  event?: DisplayableEvent,
  manifest?: NostrPostManifest,
  names?: UpdateNames
): FieldUpdate[] => {
  const comments = (interactionEvents ?? [])
    .filter((e) => isCommentKind(e.kind) && editors.has(e.pubkey) && isUpdateComment(e.content))
    .sort((a, b) => a.created_at - b.created_at);
  const updates: FieldUpdate[] = [];
  let current = event;
  for (const comment of comments) {
    updates.push(...fieldUpdates(comment, current, manifest, names));
    current = current && withUpdates(current, manifest, [comment], [comment.pubkey]);
  }
  return updates;
};

// Types whose lists hold objects: places, pages, people, rows
const OBJECT_TYPES = new Set(['geo', 'ref', 'profile', 'object']);

/** Whether one line of text can say the field's value: not rows, or a list of places or pages */
const fitsOneLine = (field: PostField): boolean =>
  !isGroupField(field) && !(isListField(field) && OBJECT_TYPES.has(baseType(field.type)));

/** The fields an update comment for an event of `kind` can't change, by id (#509) */
export function fieldsNotInUpdates(manifest: NostrPostManifest, kind: number): string[] {
  const said = new Set(
    getFieldsByKind(manifest, kind, [kind])
      .filter((field) => fitsOneLine(field) || isLinkedField(field, kind))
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
 * are serialized via the plugin's serializeValue, places, pages, people and dates with links
 * (`linkedText`, ADR-0030; `-` when it was cleared). Newlines inside a value are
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
  const linkedIds = new Set(
    manifest.fields.filter((field) => isLinkedField(field, eventKind)).map((field) => field.id)
  );
  const said = (field: PostField, values: Record<string, unknown>): string =>
    linkedIds.has(field.id)
      ? linkedText(field, values[field.id]) || NO_VALUE
      : (serializeFieldValue(field, values[field.id]) ?? '');

  for (const field of getFieldsByKind(manifest, eventKind, [eventKind])) {
    // Skip enrichment/attachment fields — their values are derived from other fields
    // and should not be independently diffed or emitted as update lines.
    if (field.attachTo || !(linkedIds.has(field.id) || fitsOneLine(field))) continue;
    const value = said(field, newValues);
    if (value && value !== said(field, originalValues))
      lines.set(field.id, `update:${field.id}:${value}`);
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
    const items = listValue(stored).map((v) =>
      typeof v === 'string' && refAddress(v) ? entityFromAddress(v) : v
    );
    return isListField(field) ? items : items[0];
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

/** The items of a field in a role with what the event's tags say of them (`FieldPlugin.inRole`) */
function withTagIds(field: PostField, value: unknown, tags: string[][]): unknown {
  const inRole = field.input?.linkOnly === true ? getField(field.uiPlugin)?.inRole : undefined;
  if (!inRole || value === undefined) return value;
  const items = inRole.read(listValue(value), tags);
  if (allowsSeveral(field)) return items;
  return isListField(field) ? items.slice(0, 1) : items[0];
}

/**
 * The tags without the ids of what structured content keeps in a role (a venue where a beer was
 * tasted), as `readPostRoles` leaves out those of a text's lines
 */
function withoutRoleIds(
  fields: ResolvedPostField[],
  content: Record<string, unknown>,
  tags: string[][]
) {
  const links = fields.flatMap((field) => {
    const inRole = field.input?.linkOnly === true ? getField(field.uiPlugin)?.inRole : undefined;
    if (!inRole || field.target.target !== 'content') return [];
    return listValue(contentValue(field, field.target, content, '')).flatMap(
      (item) => inRole.name(item, field)?.links ?? []
    );
  });
  return tags.filter(([name, , url]) => !(name === 'i' && url && links.includes(url)));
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
  const prefill: Record<string, unknown> = Object.fromEntries(
    manifest.fields.flatMap((field) =>
      field.id in roles.values
        ? [[field.id, withTagIds(field, roles.values[field.id], event.tags)]]
        : []
    )
  );

  const fields = getFieldsByKind(manifest, event.kind, [event.kind]);
  const tagsOf = fieldTags(
    fields,
    event.kind,
    parsedContent ? withoutRoleIds(fields, parsedContent, roles.tags) : roles.tags
  );
  for (const field of fields) {
    if (field.id in roles.values) continue;
    const target = field.mapTo.find((t) => t.kind === event.kind);
    let value: unknown;
    if (target?.target === 'content') {
      value = withTagIds(field, contentValue(field, target, parsedContent, roles.text), event.tags);
    } else if (target?.target === 'tag' && target.tagName && prefill[field.id] === undefined) {
      // Of several tags the first: a source's `proxy`, not the `r` others write too (#752)
      value = tagValue(field, target.tagName, tagsOf(field, target.tagName));
    }
    if (value !== undefined) prefill[field.id] = value;
  }

  return prefill;
}
