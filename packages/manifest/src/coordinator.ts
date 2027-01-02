/**
 * @stufftr/manifest - EventCoordinator
 *
 * The EventCoordinator takes a Manifest and Form Data, then produces a Bundle
 * of unsigned events with cross-linking tags. This is the heart of the
 * "split-storage" system.
 *
 * Architecture: Pure functional approach using data transformation pipelines.
 */

import { extractGeohash, geohashPrefixTags } from '@stufftr/core/helpers/geohash';
import type { Result } from '@stufftr/core/helpers/result';
import { isAddressableKind } from '@stufftr/core/nostr/address';
import type { NostrTag, UnsignedNostrEvent } from '@stufftr/core/nostr/event';
import { withExternalIdKinds } from '@stufftr/core/nostr/nip73';
import { dedupeTags } from '@stufftr/core/nostr/tags';
import { withAlt } from './alt';
import type { FieldParts } from './fieldChange';
import type { CellCodec } from './groupCell';
import { groupRows, isGroupField } from './groupFields';
import { groupTagFields, withTagExtra } from './groupTags';
import { fieldLabel, validateManifest } from './manifest';
import {
  getActiveKinds,
  getFieldsByKind,
  getFieldTargets,
  isStructuredContentKind,
  type ResolvedPostField,
} from './manifestMappings';
import { ruleErrors } from './manifestRules';
import { manifestLabelTags, NAMESPACE } from './nip78';
import { setValueAtPath } from './objectPath';
import { plainTextContent, structuredContentValue, unlinkedValues } from './postRoles';
import { postTypeRefTags } from './postTypeRef';
import { toScale } from './ratingScale';
import { refAddresses } from './refValues';
import { DEFAULT_SCHEMA_MESSAGES, requiredFieldText } from './schemaMessages';
import type { EventBundle, FormData, NostrPostManifest, PostField, ValidationError } from './types';
import { baseType, validateFieldValue } from './valueSchema';
import { groupRequiredErrors, hiddenByRule, publishedFormData } from './visibility';

/**
 * Configuration for event coordination.
 */
export interface CoordinatorConfig {
  pubkey?: string; // Public key for the events (can be added later)
  createdAt?: number; // Unix timestamp (defaults to now)
  selectedFormatId?: string;
  activeKinds?: number[];
  /** Optional per-field tag serializer. Called with (value, field) before the default serializer. */
  tagSerializer?: (value: unknown, field: PostField) => string | undefined;
  /**
   * Optional manifest reference (`a` tag value) to embed in produced events.
   * Format: "30078:<pubkey>:stufftr:<manifest-id>", or `<dashboard address>#<element id>` for a post
   * type placed inline in a dashboard (#701, Q36).
   * When set, each event gets an `["a", "<address>"]` tag so viewers can auto-fetch the manifest,
   * and for a part the label `["l", "<element id>", "stufftr.part"]` (`postTypeRefTags`).
   */
  manifestRef?: string;
  /**
   * Optional `d` tag value for parameterized replaceable events (kinds 30000-39999).
   * If not set, an empty string is used as default per NIP-01.
   */
  dTag?: string;
  /**
   * Optional hook to produce extra tags for a field value.
   * Called per tag field after the primary tag is emitted.
   * Used by plugins that need to emit multiple tags from a single field
   * (e.g. venue plugin emits NIP-73 "i" tags and "location" alongside the "g" geohash).
   */
  extraTagsFn?: (value: unknown, field: PostField) => [string, ...string[]][] | undefined;
  /** The ids of a value outside Nostr (`ThingCodec`), by its plugin */
  idsOf?: CellCodec['idsOf'];
}

/**
 * No value: missing, `null`, or `''` where the field doesn't hold text (what a cleared input
 * sends for a list or a number, #668). `''` is a value of a `string` field.
 */
const hasNoValue = (field: PostField, value: unknown): boolean =>
  value === undefined || value === null || (value === '' && field.type !== 'string');

/** What is wrong with a field's value: its schema's, then what a group's rows lack */
const valueError = (
  field: PostField,
  value: unknown,
  formData: FormData
): ValidationError | undefined => {
  // An empty value (a cleared input) has nothing to check; required fields are checked before
  if (hasNoValue(field, value)) return undefined;
  const typeValidation = validateFieldValue(field, value);
  if (!typeValidation.success) return typeValidation.error;
  const [missing] = groupRequiredErrors(field, formData);
  if (!missing) return undefined;
  const message = `${missing}: ${DEFAULT_SCHEMA_MESSAGES.requiredValue}`;
  return { field: field.id, message, code: 'MISSING_REQUIRED_FIELD' };
};

/**
 * Validates form data against a manifest.
 */
export const validateFormData = (
  manifest: NostrPostManifest,
  given: FormData,
  config: Pick<CoordinatorConfig, 'selectedFormatId' | 'activeKinds'> = {}
): Result<void, ValidationError[]> => {
  const errors: ValidationError[] = [];
  // A field its visibility rule hides has no value, and isn't asked for (#558)
  const hidden = hiddenByRule(manifest, given);
  const formData = publishedFormData(manifest, given);
  const activeKinds = getActiveKinds(manifest, config);

  // Check all required fields are present; with no kinds (hooks only) every field counts
  for (const field of manifest.fields.filter((f) => !hidden.has(f.id))) {
    const hasActiveMapping =
      activeKinds.length === 0 ||
      getFieldTargets(field).some((target) => activeKinds.includes(target.kind));

    if (field.required && hasActiveMapping && hasNoValue(field, formData[field.id])) {
      errors.push({
        field: field.id,
        message: requiredFieldText(fieldLabel(field)),
        code: 'MISSING_REQUIRED_FIELD',
      });
    }
  }

  // Validate field types
  for (const [fieldId, value] of Object.entries(formData)) {
    const field = manifest.fields.find((f) => f.id === fieldId);

    if (!field) {
      errors.push({
        field: fieldId,
        message: `Unknown field "${fieldId}" not in manifest`,
        code: 'UNKNOWN_FIELD',
      });
      continue;
    }

    const invalid = valueError(field, value, formData);
    if (invalid) errors.push(invalid);
  }

  // Checks across fields, once each value is valid on its own
  if (errors.length === 0) errors.push(...ruleErrors(manifest, formData));

  if (errors.length > 0) {
    return { success: false, error: errors };
  }

  return { success: true, data: undefined };
};

const addAddressableDTagIfNeeded = (
  kind: number,
  tagFields: ResolvedPostField[],
  tags: NostrTag[],
  dTag?: string
) => {
  if (!isAddressableKind(kind)) return;

  const hasDTag = tagFields.some((field) => field.target.tagName === 'd');
  if (hasDTag) return;

  if (dTag !== undefined) {
    tags.push(['d', dTag]);
    return;
  }

  tags.push(['d', '']);
};

const buildContentForKind = (
  kind: number,
  contentFields: ResolvedPostField[],
  formData: FormData,
  codec: CellCodec
): string => {
  if (contentFields.length === 0) {
    return isStructuredContentKind(kind) ? '{}' : '';
  }

  if (!isStructuredContentKind(kind)) {
    return plainTextContent(contentFields, formData, codec);
  }

  const contentObj: Record<string, unknown> = {};
  for (const field of contentFields) {
    const value = formData[field.id];
    if (hasNoValue(field, value)) continue;
    const stored = structuredContentValue(field, value);
    if (field.target.path) setValueAtPath(contentObj, field.target.path, stored);
    else contentObj[field.id] = stored;
  }

  return JSON.stringify(contentObj);
};

const appendTagValue = (
  tags: NostrTag[],
  tagName: string,
  value: unknown,
  config: CoordinatorConfig,
  field: PostField
) => {
  const target = 'target' in field ? (field as ResolvedPostField).target : undefined;
  if (target?.scale) {
    const scaled = toScale(value, field, target.scale, !!target.tagExtra?.length);
    if (scaled) tags.push([tagName, scaled, ...(target.tagExtra ?? [])]);
    return;
  }
  const custom = config.tagSerializer?.(value, field);
  // A referenced entity without its plugin loaded: its address
  const stringValue =
    custom ??
    (baseType(field.type) === 'ref' ? refAddresses(value)[0] : undefined) ??
    serializeTagValue(value);
  // Skip empty values — plugins can return '' from serializeValue to suppress emission
  if (!stringValue) return;
  tags.push([tagName, stringValue, ...(target?.tagExtra ?? [])]);
};

/**
 * A role field's `a` tags (fields mapped to an `a` tag and to plain-text content) say their
 * role in the fourth slot, `stufftr:<field id>` (#24), so a view reads the role from the tag
 * whatever language the content's labels are in
 */
const markRoles = (tags: NostrTag[], from: number, roleId: string | undefined) => {
  if (!roleId) return;
  for (let i = from; i < tags.length; i++) {
    const tag = tags[i];
    if (tag?.[0] !== 'a' || tag[1] === undefined) continue;
    tags[i] = ['a', tag[1], tag[2] ?? '', `${NAMESPACE}:${roleId}`, ...tag.slice(4)];
  }
};

const appendGeohashTags = (
  tags: NostrTag[],
  value: unknown,
  config: CoordinatorConfig,
  field: PostField
) => {
  const geohash = extractGeohash(value);
  if (!geohash) {
    appendTagValue(tags, 'g', value, config, field);
    return;
  }

  tags.push(...geohashPrefixTags(geohash));
};

const appendTagMappings = (
  tagFields: ResolvedPostField[],
  formData: FormData,
  config: CoordinatorConfig,
  tags: NostrTag[],
  roleIds: Set<string>
) => {
  for (const field of tagFields) {
    const value = formData[field.id];
    if (hasNoValue(field, value) || !field.target.tagName) continue;
    const from = tags.length;

    // A list: a tag per value
    for (const item of Array.isArray(value) ? value : [value]) {
      if (field.target.tagName === 'g') appendGeohashTags(tags, item, config, field);
      else appendTagValue(tags, field.target.tagName, item, config, field);
    }
    markRoles(
      tags,
      from,
      field.target.tagName === 'a' && roleIds.has(field.id) ? field.id : undefined
    );
  }
};

const appendExtraTags = (
  tagFields: ResolvedPostField[],
  formData: FormData,
  extraTagsFn: CoordinatorConfig['extraTagsFn'],
  tags: NostrTag[]
) => {
  if (!extraTagsFn) return;

  for (const field of tagFields) {
    const value = formData[field.id];
    if (hasNoValue(field, value)) continue;

    const extras = extraTagsFn(value, field);
    if (!extras) continue;

    for (const tag of extras) {
      tags.push(tag);
    }
  }
};

/**
 * The tags of groups' fields (#558): each row's, as a field's of its own. An `a` tag says which
 * (`stufftr:<group>.<field>`); a plugin's own tag gets the target's `tagExtra` where it's shorter
 * (NIP-52's `["p", <pubkey>, "", "performer"]`).
 */
const appendGroupTags = (
  kind: number,
  fields: ResolvedPostField[],
  formData: FormData,
  config: CoordinatorConfig,
  tags: NostrTag[]
) => {
  for (const field of new Map(fields.filter(isGroupField).map((f) => [f.id, f])).values()) {
    const tagged = groupTagFields(field, kind);
    for (const row of groupRows(formData[field.id])) {
      for (const sub of tagged) {
        const made: NostrTag[] = [];
        appendTagMappings([sub], row, config, made, new Set());
        markRoles(made, 0, `${field.id}.${sub.id}`);
        const extra: NostrTag[] = [];
        appendExtraTags([sub], row, config.extraTagsFn, extra);
        tags.push(...made, ...extra.map((tag) => withTagExtra(tag, sub.target)));
      }
    }
  }
};

/**
 * Creates an unsigned Nostr event for a specific kind.
 */
const createEventForKind = (
  kind: number,
  fields: ResolvedPostField[],
  formData: FormData,
  config: CoordinatorConfig
): UnsignedNostrEvent => {
  const tags: NostrTag[] = [];

  // A group in plain text is a table in the content (#558), and a field that only links pages names
  // there what has none (ADR-0032)
  const unlinked = unlinkedValues(fields, kind, formData);
  const contentFields = fields.flatMap((f): ResolvedPostField[] => {
    if (f.id in unlinked) return [{ ...f, target: { kind, target: 'content' } }];
    const { target } = f.target;
    return target === 'content' || (target === 'table' && isGroupField(f)) ? [f] : [];
  });
  const tagFields = fields.filter((f) => f.target.target === 'tag');

  addAddressableDTagIfNeeded(kind, tagFields, tags, config.dTag);

  const content = buildContentForKind(
    kind,
    contentFields,
    { ...formData, ...unlinked },
    {
      serialize: config.tagSerializer,
      idsOf: config.idsOf,
    }
  );

  // Role fields (isPostRoleField): mapped to an `a` tag and to plain-text content
  const roleIds = new Set(
    isStructuredContentKind(kind)
      ? []
      : contentFields.flatMap(({ id }) => (id in unlinked ? [] : [id]))
  );
  appendTagMappings(tagFields, formData, config, tags, roleIds);
  appendExtraTags(tagFields, formData, config.extraTagsFn, tags);
  appendGroupTags(kind, fields, formData, config, tags);

  // The post type: its address, and the part of a dashboard it is (#701, Q36)
  if (config.manifestRef) tags.push(...postTypeRefTags(config.manifestRef));

  return {
    kind,
    created_at: config.createdAt || Math.floor(Date.now() / 1000),
    // NIP-73: a `k` tag per kind of the event's `i` tags (e.g. a venue's `iso3166:CZ`)
    tags: withExternalIdKinds(dedupeTags(tags)),
    content,
    pubkey: config.pubkey || '',
  };
};

/** The event with the tags its post type gives every event of the kind (`fixedTags`) */
const withFixedTags = (
  { fixedTags = [] }: NostrPostManifest,
  event: UnsignedNostrEvent
): UnsignedNostrEvent => {
  const fixed = fixedTags.flatMap(({ kind, tag: [name = '', ...rest] }): NostrTag[] =>
    kind === event.kind && name ? [[name, ...rest]] : []
  );
  return fixed.length > 0 ? { ...event, tags: [...fixed, ...event.tags] } : event;
};

/** What one field writes in an event of `kind`: its tags and, in plain text, its lines */
export function fieldParts(
  manifest: NostrPostManifest,
  kind: number,
  fieldId: string,
  value: unknown,
  config: Pick<CoordinatorConfig, 'tagSerializer' | 'extraTagsFn' | 'idsOf'> = {}
): FieldParts {
  const fields = getFieldsByKind(manifest, kind, [kind]).filter((f) => f.id === fieldId);
  const { tags, content } = createEventForKind(kind, fields, { [fieldId]: value }, config);
  return {
    // Not the event's own (its address) or those of all its identifiers (NIP-73 `k`)
    tags: tags.filter(([name]) => name !== 'd' && name !== 'k'),
    lines: isStructuredContentKind(kind) ? [] : content.split('\n').filter(Boolean),
  };
}

/**
 * Serializes a form value into a string suitable for a Nostr tag.
 * Handles primitive types; objects are JSON-serialized as fallback.
 */
const serializeTagValue = (value: unknown): string => {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (typeof value === 'object' && value !== null) {
    return JSON.stringify(value);
  }
  return String(value);
};

/**
 * Adds cross-linking tags between events in a bundle.
 * This is a placeholder for future implementation of event references.
 */
const addCrossLinks = (events: UnsignedNostrEvent[]): UnsignedNostrEvent[] => {
  // Future: Add 'e' tags to link related events
  // For now, return events as-is
  return events;
};

/**
 * Coordinates the creation of a bundle of Nostr events from form data.
 *
 * This is the main entry point for the EventCoordinator.
 */
export const coordinateEvents = (
  manifest: NostrPostManifest,
  given: FormData,
  config: CoordinatorConfig = {}
): Result<EventBundle, ValidationError[]> => {
  // Validate manifest
  const manifestValidation = validateManifest(manifest);
  if (!manifestValidation.success) {
    return manifestValidation as Result<EventBundle, ValidationError[]>;
  }

  // Validate form data
  const formData = publishedFormData(manifest, given);
  const formValidation = validateFormData(manifest, formData, config);
  if (!formValidation.success) {
    return formValidation as Result<EventBundle, ValidationError[]>;
  }

  const activeKinds = getActiveKinds(manifest, config);

  // If the manifest opts out of linking, strip the manifestRef from config
  const effectiveConfig =
    manifest.linkManifest === false ? { ...config, manifestRef: undefined } : config;

  // Create events for each required kind
  const events: UnsignedNostrEvent[] = [];

  for (const kind of activeKinds) {
    const fieldsForKind = getFieldsByKind(manifest, kind, activeKinds);
    if (fieldsForKind.length === 0) {
      continue;
    }
    const event = withAlt(
      withFixedTags(manifest, createEventForKind(kind, fieldsForKind, formData, effectiveConfig)),
      manifest,
      formData,
      config.selectedFormatId
    );
    // Which manifest made it, by id: works unpublished, and relays can combine it with #a
    events.push(
      manifest.linkManifest === false
        ? event
        : { ...event, tags: dedupeTags([...event.tags, ...manifestLabelTags(manifest.id)]) }
    );
  }

  // Add cross-linking tags
  const linkedEvents = addCrossLinks(events);

  const bundle: EventBundle = {
    events: linkedEvents,
    manifest,
    metadata: {
      createdAt: config.createdAt || Math.floor(Date.now() / 1000),
      sourceForm: formData,
      addressableDTag: config.dTag,
    },
  };

  return { success: true, data: bundle };
};
