/**
 * @stufftr/manifest - Manifest validation and parsing
 *
 * Pure functions for validating and working with NostrPostManifest structures.
 * All functions are immutable and side-effect free.
 */

import type { Result } from '@stufftr/core/helpers/result';
import { validateFieldOptions } from './enumOptions';
import { groupFields, isGroupField, ownTargets } from './groupFields';
import { groupTargetIssue, validateGroupColumns } from './groupIssues';
import {
  getFieldsByKind as getFieldsByKindFromMappings,
  getFieldTargets,
  getUsedKinds as getUsedKindsFromMappings,
} from './manifestMappings';
import type {
  NostrPostManifest,
  NostrTarget,
  PostField,
  PublishFormat,
  ValidationError,
} from './types';

const isValidKindNumber = (kind: number): boolean =>
  Number.isInteger(kind) && Number.isFinite(kind) && kind >= 0 && kind <= 65535;

/**
 * Validates that a NostrTarget is properly configured (with `field`, for that field: a group's
 * `table` is allowed in every kind with plain text)
 */
export const validateNostrTarget = (
  target: NostrTarget,
  field?: PostField
): Result<void, ValidationError> => {
  if (target.target === 'tag' && !target.tagName) {
    return {
      success: false,
      error: {
        field: 'tagName',
        message: 'tagName is required when target is "tag"',
        code: 'MISSING_TAG_NAME',
      },
    };
  }

  const groupIssue = field && isGroupField(field) ? groupTargetIssue(target) : undefined;
  if (groupIssue) {
    return {
      success: false,
      error: { field: 'target', message: groupIssue, code: 'INVALID_TARGET' },
    };
  }

  if (target.target === 'table' && target.kind !== 30818 && !(field && isGroupField(field))) {
    return {
      success: false,
      error: {
        field: 'target',
        message: 'target "table" is only valid for kind 30818 (NIP-54 wiki)',
        code: 'INVALID_TARGET',
      },
    };
  }

  if (!isValidKindNumber(target.kind)) {
    return {
      success: false,
      error: {
        field: 'kind',
        message: 'kind must be an integer between 0 and 65535',
        code: 'INVALID_KIND',
      },
    };
  }

  return { success: true, data: undefined };
};

/**
 * Validates a single PostField definition.
 */
export const validatePostField = (field: PostField): Result<void, ValidationError> => {
  if (!field.id || field.id.trim() === '') {
    return {
      success: false,
      error: {
        field: 'id',
        message: 'Field id is required and cannot be empty',
        code: 'MISSING_FIELD_ID',
      },
    };
  }

  if (!field.uiPlugin || field.uiPlugin.trim() === '') {
    return {
      success: false,
      error: {
        field: 'uiPlugin',
        message: 'uiPlugin is required and cannot be empty',
        code: 'MISSING_UI_PLUGIN',
      },
    };
  }

  const targets = getFieldTargets(field);
  if (targets.length === 0) {
    return {
      success: false,
      error: {
        field: 'mapTo',
        message: 'Field must define at least one mapping target',
        code: 'MISSING_MAP_TARGET',
      },
    };
  }

  for (const target of targets) {
    const targetValidation = validateNostrTarget(target, field);
    if (!targetValidation.success) {
      return targetValidation;
    }
  }

  for (const key of ['label', 'placeholder', 'description'] as const) {
    const value = field.metadata?.[key];
    if (value !== undefined && typeof value !== 'string') {
      return {
        success: false,
        error: {
          field: `metadata.${key}`,
          message: `Field metadata.${key} must be a string`,
          code: 'INVALID_FIELD_METADATA',
        },
      };
    }
  }

  return isGroupField(field) ? validateGroup(field) : validateFieldOptions(field);
};

/** A group's fields: unique ids, valid themselves, only tag targets, no group inside a table */
const validateGroup = (field: PostField): Result<void, ValidationError> => {
  const fields = groupFields(field);
  const failed = (at: string, message: string, code: string) => ({
    success: false as const,
    error: { field: at, message, code },
  });
  const inTable = field.mapTo.some((target) => target.target === 'table');
  for (const [index, sub] of fields.entries()) {
    const at = `input.fields.${index}`;
    if (fields.findIndex((f) => f.id === sub.id) !== index) {
      return failed(`${at}.id`, `Duplicate field id: ${sub.id}`, 'DUPLICATE_GROUP_FIELD_ID');
    }
    if (ownTargets(sub).some((target) => target.target !== 'tag')) {
      return failed(`${at}.mapTo`, "A group's field may only map to tags", 'INVALID_TARGET');
    }
    if (inTable && isGroupField(sub)) {
      return failed(at, "A table can't hold a group in a group", 'NESTED_GROUP_IN_TABLE');
    }
    const checked = validatePostField({
      ...sub,
      mapTo: ownTargets(sub).length ? ownTargets(sub) : groupContentTargets(field),
    });
    if (!checked.success) {
      return failed(`${at}.${checked.error.field}`, checked.error.message, checked.error.code);
    }
  }
  return { success: true, data: undefined };
};

/** Targets a group's field without its own is checked with: as if it were a field in JSON */
const groupContentTargets = (field: PostField): NostrTarget[] =>
  field.mapTo.map(() => ({ kind: 30078, target: 'content' }));

/**
 * Validates an entire NostrPostManifest.
 */
export const validateManifest = (manifest: NostrPostManifest): Result<void, ValidationError[]> => {
  const errors: ValidationError[] = [];

  // Basic manifest validation
  validateManifestBasics(manifest, errors);

  // Field validation
  validateManifestFields(manifest, errors);

  // Cross-field validation
  validateFieldRelationships(manifest, errors);

  if (errors.length > 0) {
    return { success: false, error: errors };
  }

  return { success: true, data: undefined };
};

/**
 * Validates basic manifest properties.
 */
const validateManifestBasics = (manifest: NostrPostManifest, errors: ValidationError[]): void => {
  if (!manifest.id || manifest.id.trim() === '') {
    errors.push({
      field: 'id',
      message: 'Manifest id is required',
      code: 'MISSING_MANIFEST_ID',
    });
  }

  if (!manifest.version || manifest.version.trim() === '') {
    errors.push({
      field: 'version',
      message: 'Manifest version is required',
      code: 'MISSING_VERSION',
    });
  }

  const extendsValue = manifest.extends;
  const hasValidExtends =
    typeof extendsValue === 'string'
      ? extendsValue.trim().length > 0
      : Array.isArray(extendsValue) && extendsValue.some((e) => e.trim().length > 0);

  const hasFieldsArray = Array.isArray(manifest.fields);
  if (!hasFieldsArray) {
    errors.push({
      field: 'fields',
      message: 'Manifest fields must be an array',
      code: 'MISSING_FIELDS',
    });
    return;
  }
  if (manifest.fields.length === 0 && !hasValidExtends) {
    errors.push({
      field: 'fields',
      message: 'Manifest must have at least one field',
      code: 'MISSING_FIELDS',
    });
  }
};

const validatePublishFormat = (format: PublishFormat): Result<void, ValidationError> => {
  if (!format.id || format.id.trim() === '') {
    return {
      success: false,
      error: {
        field: 'id',
        message: 'Publish format id is required',
        code: 'MISSING_PUBLISH_FORMAT_ID',
      },
    };
  }

  if (!format.label || format.label.trim() === '') {
    return {
      success: false,
      error: {
        field: 'label',
        message: 'Publish format label is required',
        code: 'MISSING_PUBLISH_FORMAT_LABEL',
      },
    };
  }

  // `kinds: []` publishes no event of its own, only what plugins' publish hooks do
  // (e.g. save a place to a list)
  if (!Array.isArray(format.kinds)) {
    return {
      success: false,
      error: {
        field: 'kinds',
        message: 'Publish format must define its kinds',
        code: 'MISSING_PUBLISH_FORMAT_KINDS',
      },
    };
  }

  for (const kind of format.kinds) {
    if (!isValidKindNumber(kind)) {
      return {
        success: false,
        error: {
          field: 'kinds',
          message: 'Publish format kinds must be integers between 0 and 65535',
          code: 'INVALID_KIND',
        },
      };
    }
  }

  return { success: true, data: undefined };
};

/**
 * Validates individual fields in the manifest.
 */
const validateManifestFields = (manifest: NostrPostManifest, errors: ValidationError[]): void => {
  for (const [index, format] of (manifest.publishFormats ?? []).entries()) {
    const formatValidation = validatePublishFormat(format);
    if (!formatValidation.success) {
      errors.push({
        ...formatValidation.error,
        field: `publishFormats.${index}.${formatValidation.error.field}`,
      });
    }
  }

  for (const field of manifest.fields || []) {
    const fieldValidation = validatePostField(field);
    if (!fieldValidation.success) {
      errors.push({
        ...fieldValidation.error,
        field: `fields.${field.id}.${fieldValidation.error.field}`,
      });
    }
  }
};

/** Publish formats: unique ids, at most one default, only kinds some field maps to */
const validatePublishFormats = (manifest: NostrPostManifest, errors: ValidationError[]): void => {
  const formats = manifest.publishFormats ?? [];
  const formatIds = new Set<string>();
  for (const [index, format] of formats.entries()) {
    if (formatIds.has(format.id)) {
      errors.push({
        field: `publishFormats.${index}.id`,
        message: `Duplicate publish format id: ${format.id}`,
        code: 'DUPLICATE_PUBLISH_FORMAT_ID',
      });
    }
    formatIds.add(format.id);
  }

  if (formats.filter((format) => format.default).length > 1) {
    errors.push({
      field: 'publishFormats',
      message: 'Only one publish format can be the default',
      code: 'MULTIPLE_DEFAULT_PUBLISH_FORMATS',
    });
  }

  const usedKinds = new Set(getUsedKindsFromMappings(manifest));
  for (const [index, format] of formats.entries()) {
    for (const kind of format.kinds.filter((k) => !usedKinds.has(k))) {
      errors.push({
        field: `publishFormats.${index}.kinds`,
        message: `Publish format ${format.id} includes kind ${kind} that is not used in any field mapping`,
        code: 'UNUSED_PUBLISH_FORMAT_KIND',
      });
    }
  }
};

/** Field ids are unique; returns them */
const validateFieldIds = (fields: PostField[], errors: ValidationError[]): Set<string> => {
  const fieldIds = new Set<string>();
  for (const field of fields) {
    // Rules read the manifest's constants as `constants` (`{ "var": "constants.max" }`)
    if (field.id === 'constants') {
      errors.push({
        field: `fields.${field.id}`,
        message: 'A field can\'t be called "constants": rules read the constants by that name',
        code: 'RESERVED_FIELD_ID',
      });
    }
    if (fieldIds.has(field.id)) {
      errors.push({
        field: `fields.${field.id}`,
        message: `Duplicate field id: ${field.id}`,
        code: 'DUPLICATE_FIELD_ID',
      });
    }
    fieldIds.add(field.id);
  }
  return fieldIds;
};

/** `attachTo` names another existing field */
const validateAttachTargets = (
  fields: PostField[],
  fieldIds: Set<string>,
  errors: ValidationError[]
): void => {
  for (const field of fields) {
    if (!field.attachTo) continue;
    if (field.attachTo === field.id) {
      errors.push({
        field: `fields.${field.id}.attachTo`,
        message: `Field ${field.id} cannot attach to itself`,
        code: 'INVALID_ATTACH_TARGET',
      });
    } else if (!fieldIds.has(field.attachTo)) {
      errors.push({
        field: `fields.${field.id}.attachTo`,
        message: `Field ${field.id} attaches to missing field ${field.attachTo}`,
        code: 'UNKNOWN_ATTACH_TARGET',
      });
    }
  }
};

/**
 * Validates relationships between fields and other manifest properties.
 */
const validateFieldRelationships = (
  manifest: NostrPostManifest,
  errors: ValidationError[]
): void => {
  if (!Array.isArray(manifest.fields)) return;
  const fieldIds = validateFieldIds(manifest.fields, errors);
  validateAttachTargets(manifest.fields, fieldIds, errors);
  validateGroupColumns(manifest, errors);
  validatePublishFormats(manifest, errors);
};

/**
 * Gets all fields that map to a specific Nostr kind.
 */
/** A field's label: `metadata.label`, else its id */
export const fieldLabel = (field: PostField): string => field.metadata?.label || field.id;

/** A field's description (`metadata.description`), if it has a non-empty one */
export const fieldDescription = (field: PostField): string | undefined =>
  field.metadata?.description?.trim() || undefined;

export const getFieldsByKind = (manifest: NostrPostManifest, kind: number): PostField[] => {
  return getFieldsByKindFromMappings(manifest, kind);
};

/**
 * Field ids in the order views show them: those in `viewOrder` first (unknown ids skipped),
 * then the other fields in manifest order.
 */
export const viewFieldOrder = (manifest: NostrPostManifest): string[] => {
  const ids = manifest.fields.map((field) => field.id);
  const listed = new Set((manifest.view?.order ?? []).filter((id) => ids.includes(id)));
  return [...listed, ...ids.filter((id) => !listed.has(id))];
};

/**
 * Gets all unique Nostr kinds used in the manifest.
 */
export const getUsedKinds = (manifest: NostrPostManifest): number[] => {
  return getUsedKindsFromMappings(manifest);
};

/**
 * Finds a field by its ID.
 */
export const findFieldById = (
  manifest: NostrPostManifest,
  fieldId: string
): PostField | undefined => {
  return manifest.fields.find((field) => field.id === fieldId);
};

/**
 * Gets all required fields from the manifest.
 */
export const getRequiredFields = (manifest: NostrPostManifest): PostField[] => {
  return manifest.fields.filter((field) => field.required === true);
};

export { resolveManifest } from './manifestInheritance';
