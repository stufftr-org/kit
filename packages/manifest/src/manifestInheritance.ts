/**
 * @stufftr/manifest - Manifest inheritance (`extends`)
 *
 * Merges a child manifest onto its parent. Pure functions over immutable data.
 */

import type { ManifestList, NostrPostManifest, PostField, PublishFormat } from './types';

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Parent items in order with child items of the same id merged in, then child-only items */
const mergeById = <T extends { id: string }>(
  parentItems: readonly T[],
  childItems: readonly T[],
  merge: (parentItem: T, childItem: T) => T
): T[] => {
  const childById = new Map(childItems.map((item) => [item.id, item]));
  const parentIds = new Set(parentItems.map((item) => item.id));
  return [
    ...parentItems.map((item) => {
      const childItem = childById.get(item.id);
      return childItem ? merge(item, childItem) : item;
    }),
    ...childItems.filter((item) => !parentIds.has(item.id)),
  ];
};

/** A field's `input` over its parent's: per key, with `value.schema` merged per keyword (#651) */
const mergeInput = (parent: PostField['input'], child: PostField['input']): PostField['input'] => {
  if (!parent || !child) return parent ?? child;
  const schemas = [parent.value?.schema, child.value?.schema];
  const [parentSchema, childSchema] = schemas;
  const schema =
    isPlainObject(parentSchema) && isPlainObject(childSchema)
      ? { ...parentSchema, ...childSchema }
      : (childSchema ?? parentSchema);
  const value =
    parent.value || child.value
      ? { ...parent.value, ...child.value, ...(schema === undefined ? {} : { schema }) }
      : undefined;
  return { ...parent, ...child, ...(value ? { value } : {}) };
};

/**
 * A child field over a parent field: `metadata` per key, `input` per key with the value's
 * schema per keyword, so the child patches only what it names; `attachTo: null` clears the
 * parent's attachment
 */
const mergeField = (parentField: PostField, childField: PostField): PostField => {
  const merged: PostField = {
    ...parentField,
    ...childField,
    metadata:
      parentField.metadata || childField.metadata
        ? { ...parentField.metadata, ...childField.metadata }
        : undefined,
    input: mergeInput(parentField.input, childField.input),
  };
  if (childField.attachTo === null) delete merged.attachTo;
  return merged;
};

/** A config entry like a section, a rule or a derived link: merged by its `id` */
type Identified = { id: string };

const isIdList = (value: unknown): value is Identified[] =>
  Array.isArray(value) &&
  value.length > 0 &&
  value.every((item) => isPlainObject(item) && typeof item.id === 'string');

/** Parent entries in order, a child entry with the same id replacing its parent's, then the child's new ones */
const mergeByKey = (parentItems: Identified[], childItems: Identified[]): Identified[] =>
  mergeById(parentItems, childItems, (_parentItem, childItem) => childItem);

/** A config object (e.g. `wikiConfig`) of a child over its parent's, per key */
const mergeConfig = (
  parentConfig: Record<string, unknown>,
  childConfig: Record<string, unknown>
): Record<string, unknown> => {
  const merged: Record<string, unknown> = { ...parentConfig, ...childConfig };
  for (const [key, parentValue] of Object.entries(parentConfig)) {
    const childValue = childConfig[key];
    if (isIdList(parentValue) && isIdList(childValue)) {
      merged[key] = mergeByKey(parentValue, childValue);
    }
  }
  return merged;
};

/** Keys other than the ones resolveManifest merges itself whose values are objects in both */
const mergeConfigKeys = (
  parent: Record<string, unknown>,
  child: Record<string, unknown>
): Record<string, unknown> => {
  const handled = new Set(['fields', 'publishFormats', 'lists', 'metadata', 'extends']);
  const merged: Record<string, unknown> = {};
  for (const [key, parentValue] of Object.entries(parent)) {
    const childValue = child[key];
    if (handled.has(key)) continue;
    if (isPlainObject(parentValue) && isPlainObject(childValue)) {
      merged[key] = mergeConfig(parentValue, childValue);
    } else if (isIdList(parentValue) && isIdList(childValue)) {
      // Top-level lists of entries with ids, e.g. `rules`
      merged[key] = mergeByKey(parentValue, childValue);
    }
  }
  return merged;
};

/**
 * Resolves manifest inheritance by merging a child manifest onto a parent.
 *
 * Merge rules:
 * - Child `id` and `version` are always preserved.
 * - `fields`: parent fields form the base; child fields with matching `id` override
 *   (a field's `metadata` and `input` are merged per key, `input.value.schema` per keyword, so
 *   the child can patch individual keys without repeating the rest; `attachTo: null` clears the
 *   parent's). Child-only fields are appended after parent fields.
 * - `publishFormats` and `lists`: same override-then-append strategy as fields.
 * - `metadata`: shallow-merged (`{ ...parent.metadata, ...child.metadata }`).
 * - `linkManifest`: child's value takes priority; falls back to parent's.
 * - Lists of entries with ids (`rules`, `view.sections`, `wikiConfig`'s derived links) at the
 *   top or in a config object keep the parent's entries in order, a child entry with the same
 *   `id` replacing its parent's, then the child's new ones: by `id` only, never by label, so a
 *   child can translate labels (`{ id: 'reviews', label: 'Recenze' }`). Other keys whose values
 *   are objects in both (`view`, `wikiConfig`) are merged per key; any other value is the child's.
 * - `extends` is not forwarded to the resolved manifest.
 *
 * The caller is responsible for fetching the parent manifest referenced by
 * `child.extends` before calling this function.
 */
export const resolveManifest = (
  child: NostrPostManifest,
  parent: NostrPostManifest
): NostrPostManifest => {
  const mergedFields = mergeById(parent.fields ?? [], child.fields ?? [], mergeField);
  const mergedFormats = mergeById<PublishFormat>(
    parent.publishFormats ?? [],
    child.publishFormats ?? [],
    (parentFormat, childFormat) => ({ ...parentFormat, ...childFormat })
  );
  const mergedLists = mergeById<ManifestList>(parent.lists ?? [], child.lists ?? [], (p, c) => ({
    ...p,
    ...c,
  }));

  // Drop `extends` from both parent and child so it doesn't propagate to the resolved manifest
  const { extends: _parentExtendsRef, ...parentRest } = parent;
  const { extends: _extendsRef, ...childRest } = child;
  void _parentExtendsRef;
  void _extendsRef;

  return {
    ...parentRest,
    ...childRest,
    ...mergeConfigKeys(parentRest, childRest),
    fields: mergedFields,
    publishFormats: mergedFormats.length > 0 ? mergedFormats : undefined,
    lists: mergedLists.length > 0 ? mergedLists : undefined,
    linkManifest: child.linkManifest ?? parent.linkManifest,
    metadata:
      parent.metadata || child.metadata ? { ...parent.metadata, ...child.metadata } : undefined,
  };
};
