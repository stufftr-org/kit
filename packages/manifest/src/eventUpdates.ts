/**
 * @stufftr/manifest - Update-comment parsing and event patching
 *
 * Pure functions for parsing `update:{fieldId}:{value}` comment lines and
 * applying them to Nostr events. Update comments are kind-1 replies or NIP-22 comments (`./comments`).  No Lit or plugin-registry dependencies.
 */

import { isCommentKind } from '@stufftr/core/nostr/comments';
import type { DisplayableEvent, NostrTag } from '@stufftr/core/nostr/event';
import { matchFieldOption } from './enumOptions';
import { getFieldsByKind, isStructuredContentKind } from './manifestMappings';
import { setValueAtPath } from './objectPath';
import { lineFields, parsePostRoles } from './postRoles';
import { toScale } from './ratingScale';
import { tagMatcher } from './targetTags';
import type { NostrPostManifest, NostrTarget, PostField } from './types';

export const UPDATE_COMMENT_PATTERN = /^update\s*:\s*([^:]+?)\s*:\s*([\s\S]+)$/i;

/** If `s` looks like a JSON object string, parse it; otherwise return `s` as-is. */
export const tryParseJsonObject = (s: string): unknown => {
  if (!s.trimStart().startsWith('{')) return s;
  try {
    return JSON.parse(s);
  } catch {
    return s;
  }
};

export const parseUpdateComment = (
  content: string
): { fieldId: string; rawValue: string } | undefined => {
  const [, fieldId, rawValue] = content.trim().match(UPDATE_COMMENT_PATTERN) ?? [];
  if (fieldId === undefined || rawValue === undefined) return undefined;
  return { fieldId: fieldId.trim(), rawValue: rawValue.trim() };
};

/** Returns true if every non-empty line in the content is an update-comment line. */
export function isUpdateComment(content: string): boolean {
  const lines = content.split('\n').filter((l) => l.trim());
  return lines.length > 0 && lines.every((l) => UPDATE_COMMENT_PATTERN.test(l.trim()));
}

/**
 * Applies a line whose value is more than text (a place, a page, people, a date): the changed
 * event; undefined for the fields it leaves to the text (`applyFieldText` of `@stufftr/posts`)
 */
export type ApplyFieldLine = (
  event: DisplayableEvent,
  fieldId: string,
  rawValue: string
) => DisplayableEvent | undefined;

const parseBoolean = (rawValue: string): boolean | undefined => {
  const normalized = rawValue.trim().toLowerCase();
  if (['true', '1', 'yes', 'on'].includes(normalized)) return true;
  if (['false', '0', 'no', 'off'].includes(normalized)) return false;
  return undefined;
};

/**
 * A number or boolean field's value from the text an event or update comment has it as; undefined
 * when the text is none, or the field is of another type
 */
export const parseScalar = (field: PostField, rawValue: string): number | boolean | undefined => {
  if (field.type === 'boolean') return parseBoolean(rawValue);
  if (field.type !== 'number') return undefined;
  const parsed = Number(rawValue);
  return Number.isFinite(parsed) ? parsed : undefined;
};

/** Values given as one comma-separated text */
const splitList = (rawValue: string): string[] =>
  rawValue
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);

const parseFieldValue = (
  field: PostField,
  rawValue: string,
  existingTagCount: number
): string | number | boolean | string[] | undefined => {
  switch (field.type) {
    case 'number':
    case 'boolean':
      return parseScalar(field, rawValue);
    case 'enum':
      return matchFieldOption(field, rawValue)?.value;
    case 'string[]':
      return splitList(rawValue);
    case 'string':
      return existingTagCount > 1 ? splitList(rawValue) : rawValue;
    default:
      return rawValue;
  }
};

const serializeTagValue = (value: string | number | boolean): string => String(value);

const applyContentUpdate = (
  event: DisplayableEvent,
  field: PostField,
  value: string | number | boolean | string[],
  roleFields: PostField[]
): DisplayableEvent => {
  if (!isStructuredContentKind(event.kind)) {
    const contentValue = Array.isArray(value) ? value.join('\n') : String(value);
    // The lines after the text are other fields' (`Performers: …`): they stay
    const { text } = parsePostRoles(event.content, roleFields);
    const lines = event.content.slice(text.length).replace(/^\n+/, '');
    return { ...event, content: lines ? `${contentValue}\n${lines}` : contentValue };
  }

  let structuredContent: Record<string, unknown> = {};
  if (event.content.trim()) {
    try {
      structuredContent = JSON.parse(event.content) as Record<string, unknown>;
    } catch {
      structuredContent = {};
    }
  }

  const [only, ...more] = field.mapTo;
  if (only?.path && more.length === 0) {
    setValueAtPath(structuredContent, only.path, value);
  } else {
    structuredContent[field.id] = value;
  }

  return { ...event, content: JSON.stringify(structuredContent) };
};

/** A rating on the scales others read (`ratingScale`): all its tags change, or the old one counts */
const applyScaled = (
  event: DisplayableEvent,
  field: PostField,
  value: unknown,
  all: readonly NostrTarget[]
): DisplayableEvent => {
  const scaled = field.mapTo.filter((t) => t.kind === event.kind && t.target === 'tag' && t.scale);
  const others = event.tags.filter((tag) => !scaled.some((t) => tagMatcher(t, all)(tag)));
  const own = scaled.flatMap(({ tagName, tagExtra = [], scale }): NostrTag[] => {
    const text = scale && toScale(value, field, scale, tagExtra.length > 0);
    return tagName && text ? [[tagName, text, ...tagExtra]] : [];
  });
  return { ...event, tags: [...others, ...own] };
};

const applyTagUpdate = (
  event: DisplayableEvent,
  field: PostField,
  value: string | number | boolean | string[],
  all: readonly NostrTarget[]
): DisplayableEvent => {
  const targets = field.mapTo;
  const target = targets.find(
    (candidate) => candidate.kind === event.kind && candidate.target === 'tag'
  );
  if (!target?.tagName) return event;
  if (target.scale) return applyScaled(event, field, value, all);

  const isOwn = tagMatcher(target, all);
  const filteredTags = event.tags.filter((tag) => !isOwn(tag));
  const nextValues = Array.isArray(value) ? value : [value];
  const nextTags = nextValues.map(
    (item): NostrTag => [
      target.tagName as string,
      serializeTagValue(item),
      ...(target.tagExtra ?? []),
    ]
  );

  return { ...event, tags: [...filteredTags, ...nextTags] };
};

const getTagTarget = (field: PostField, eventKind: number) => {
  const targets = field.mapTo;
  return targets.find((candidate) => candidate.kind === eventKind && candidate.target === 'tag');
};

const countExistingTagsForField = (event: DisplayableEvent, field: PostField): number =>
  event.tags.filter((tag) => {
    const target = getTagTarget(field, event.kind);
    return target?.tagName === tag[0];
  }).length;

const resolveTarget = (field: PostField, eventKind: number) => {
  const targets = field.mapTo;
  return targets.find((candidate) => candidate.kind === eventKind);
};

const applySingleUpdateComment = (
  event: DisplayableEvent,
  fieldsById: Map<string, PostField>,
  interactionEvent: DisplayableEvent,
  roleFields: PostField[],
  all: readonly NostrTarget[],
  applyLine?: ApplyFieldLine
): DisplayableEvent => {
  if (!isCommentKind(interactionEvent.kind)) return event;

  const lines = interactionEvent.content.split('\n');
  let current = event;

  for (const line of lines) {
    const update = parseUpdateComment(line);
    if (!update) continue;

    const field = fieldsById.get(update.fieldId);
    if (!field) continue;

    const applied = applyLine?.(current, field.id, update.rawValue);
    if (applied) {
      current = applied;
      continue;
    }

    const existingTagCount = countExistingTagsForField(current, field);
    const parsedValue = parseFieldValue(field, update.rawValue, existingTagCount);
    if (parsedValue === undefined) continue;

    const target = resolveTarget(field, current.kind);
    if (!target) continue;

    current =
      target.target === 'content'
        ? applyContentUpdate(current, field, parsedValue, roleFields)
        : applyTagUpdate(current, field, parsedValue, all);
  }

  return current;
};

/** Roles of `p` tags whose people the author lets update the event (e.g. NIP-52 organizers) */
export const EDITOR_ROLES = ['host', 'co-host', 'organizer', 'editor'];

/**
 * Who may update an event with update comments: its author, the people it names with an
 * editor role (`["p", pubkey, relay, "organizer"]`), and `extra` (e.g. the maintainer of the
 * calendar it's shown from)
 */
export const eventEditors = (
  event: Pick<DisplayableEvent, 'pubkey' | 'tags'>,
  extra: readonly string[] = []
): Set<string> => {
  const named = event.tags
    .filter((tag) => tag[0] === 'p' && tag[1] && EDITOR_ROLES.includes(tag[3]?.toLowerCase() ?? ''))
    .map((tag) => tag[1] as string);
  return new Set([event.pubkey, ...named, ...extra]);
};

export const applyUpdateCommentsToEvent = (
  event: DisplayableEvent,
  manifest: NostrPostManifest | undefined,
  interactionEvents: DisplayableEvent[] | undefined,
  extraEditors: readonly string[] = [],
  /** Ids of others' update comments (suggestions) the viewer chose to see applied */
  accepted: ReadonlySet<string> = new Set(),
  applyLine?: ApplyFieldLine
): DisplayableEvent => {
  if (!manifest || !interactionEvents || interactionEvents.length === 0) return event;

  const fields = getFieldsByKind(manifest, event.kind, [event.kind]);
  const all = fields.map((field) => field.target);
  // A field comes once per target: the last counts, of a rating all those on a scale
  const fieldsById = new Map<string, PostField>();
  for (const field of fields) {
    const before = fieldsById.get(field.id)?.mapTo.filter((t) => t.scale) ?? [];
    const mapTo = field.target.scale ? [...before, field.target] : [field.target];
    fieldsById.set(field.id, { ...field, mapTo });
  }
  if (fieldsById.size === 0) return event;
  const roleFields = lineFields(manifest.fields, event.kind);

  // Only trust update comments of the event's editors (eventEditors): third parties can't
  // inject `update:...` lines that alter rendering, unless the viewer accepted one
  const editors = eventEditors(event, extraEditors);
  const trustedUpdates = interactionEvents.filter(
    (ie) =>
      (editors.has(ie.pubkey) || (ie.id !== undefined && accepted.has(ie.id))) &&
      isUpdateComment(ie.content)
  );

  const sorted = [...trustedUpdates].sort((a, b) => a.created_at - b.created_at);

  return sorted.reduce(
    (current, interaction) =>
      applySingleUpdateComment(current, fieldsById, interaction, roleFields, all, applyLine),
    event
  );
};

/**
 * Others' update comments: suggested changes, which don't apply unless the viewer accepts them
 * (`applyUpdateCommentsToEvent`'s `accepted`). Newest first
 */
export const suggestedUpdates = (
  event: Pick<DisplayableEvent, 'pubkey' | 'tags'>,
  interactionEvents: DisplayableEvent[] | undefined,
  extraEditors: readonly string[] = []
): DisplayableEvent[] => {
  const editors = eventEditors(event, extraEditors);
  return (interactionEvents ?? [])
    .filter(
      (ie) => isCommentKind(ie.kind) && !editors.has(ie.pubkey) && isUpdateComment(ie.content)
    )
    .sort((a, b) => b.created_at - a.created_at);
};
