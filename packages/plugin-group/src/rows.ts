/** @stufftr/plugin-group - A group's rows while editing: what the input's buttons do, as data */

import { type GroupRow, groupFields, groupRows, groupValue } from '@stufftr/manifest/groupFields';
import type { PostField } from '@stufftr/manifest/types';
import { fieldDefault, schemaNumber } from '@stufftr/manifest/valueSchema';

/** Whether the group is a list of rows (`object[]`) */
export const isRepeating = (field: PostField): boolean => field.type === 'object[]';

/** A new row: its fields' defaults */
export const newRow = (field: PostField): GroupRow =>
  Object.fromEntries(
    groupFields(field).flatMap((sub) => {
      const value = fieldDefault(sub);
      return value === undefined ? [] : [[sub.id, value] as const];
    })
  );

/** The rows to show: a single group always has its one, a required list starts with one */
export function shownRows(field: PostField, value: unknown): GroupRow[] {
  const rows = groupRows(value);
  if (!isRepeating(field)) return [rows[0] ?? newRow(field)];
  return rows.length === 0 && field.required ? [newRow(field)] : rows;
}

/** Whether another row fits (the value schema's `maxItems`) */
export const canAddRow = (field: PostField, count: number): boolean =>
  isRepeating(field) && count < (schemaNumber(field, 'maxItems') ?? Number.POSITIVE_INFINITY);

/** A list with the item at `from` moved to `to`; the same list when there is no such place */
export function moved<T>(items: readonly T[], from: number, to: number): readonly T[] {
  const item = items[from];
  if (item === undefined || to < 0 || to >= items.length) return items;
  const rest = items.filter((_, i) => i !== from);
  return [...rest.slice(0, to), item, ...rest.slice(to)];
}

/** Rows as the field's value; undefined when there are none */
export const valueOfRows = (field: PostField, rows: readonly GroupRow[]): unknown =>
  rows.length === 0 ? undefined : groupValue(field, rows);
