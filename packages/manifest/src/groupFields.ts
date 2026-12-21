/**
 * @stufftr/manifest/groupFields - Groups (#558): a field whose value is an object made of fields
 * of its own (`type: "object"`), or a list of such objects (`object[]`, a repeating group, e.g. a
 * line-up)
 *
 * `uiPlugin: "group"`, the group's fields in `input.fields`, the list's length in
 * `input.value.schema.maxItems`. In JSON content (kinds 30078, 30079) the value is stored as it
 * is, at the group's `path`; in kinds with plain text it's a table in the content (`groupTable`).
 * What relays must find gets a tag too: a group's field may have a `mapTo` of its own with tag
 * targets, written once per row.
 */

import type { NostrPostManifest, PostField } from './types';

/** The `uiPlugin` id of groups */
export const GROUP_PLUGIN = 'group';

/** A group's row: the values of its fields by id */
export type GroupRow = Readonly<Record<string, unknown>>;

type GroupLike = Pick<PostField, 'input'> & Partial<Pick<PostField, 'uiPlugin'>>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Whether a field is a group */
export const isGroupField = (field: GroupLike): boolean =>
  field.uiPlugin === GROUP_PLUGIN && Array.isArray(field.input?.fields);

/** A group's fields; none for other fields */
export const groupFields = (field: GroupLike): readonly PostField[] =>
  isGroupField(field) ? (field.input?.fields as PostField[]) : [];

/** Every field, with the fields of groups after their group */
export const flatFields = (fields: readonly PostField[]): PostField[] =>
  fields.flatMap((field) => [field, ...flatFields(groupFields(field))]);

/** A group's value as its rows: a single group's object is the one row, anything else is none */
export const groupRows = (value: unknown): GroupRow[] =>
  (Array.isArray(value) ? value : [value]).filter(isRecord);

/** Whether a group is a list of rows (`object[]`), not one row */
export const isRepeating = (field: Pick<PostField, 'type'>): boolean => field.type === 'object[]';

/** Rows as the group's value: a list for a repeating group, else the first */
export const groupValue = (field: PostField, rows: readonly GroupRow[]): unknown =>
  isRepeating(field) ? rows : rows[0];

/**
 * A group's fields as a manifest of their own, e.g. for a form of one row. A field without a
 * `mapTo` gets the group's; `kinds` narrows every mapping to the chosen publish format's.
 */
export function groupManifest(field: PostField, kinds?: readonly number[]): NostrPostManifest {
  const active = (mapTo: PostField['mapTo']) =>
    kinds?.length ? mapTo.filter((target) => kinds.includes(target.kind)) : mapTo;
  const own = active(field.mapTo);
  return {
    id: field.id,
    version: '1',
    fields: groupFields(field).map((sub) => {
      const mapTo = active((sub as Partial<PostField>).mapTo ?? []);
      return { ...sub, mapTo: mapTo.length ? mapTo : own };
    }),
  };
}

/** The targets a group's field has itself (`mapTo` is optional there) */
export const ownTargets = (sub: PostField): PostField['mapTo'] =>
  (sub as Partial<PostField>).mapTo ?? [];

/** A label with the row it's in, as messages name it: `Band (2)` */
export const rowLabel = (label: string, row: number | undefined): string =>
  row === undefined ? label : `${label} (${row + 1})`;
