/**
 * @stufftr/manifest/altValue - A field's value as readable text (#476): what the generated `alt`
 * (`altDefault`) and templates in `text` mode (`templateFill`) write. Ratings as `4/5`, enum
 * options by label, dates as ISO dates, references and places by name; media and bare geohashes
 * are left out; each value is cut at `ALT_VALUE_MAX` characters.
 */

import { isObject } from '@stufftr/core/helpers/json';
import { templateText } from './template';
import type { EnumOption, PostField } from './types';
import { baseType, schemaNumber } from './valueSchema';

/** Longest text of one value */
export const ALT_VALUE_MAX = 140;

export const cut = (text: string, max: number): string =>
  text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;

const optionLabel = (field: PostField, value: string): string => {
  const option = field.input?.options?.find(
    (o): o is EnumOption => typeof o === 'object' && o.value === value
  );
  return option?.label ?? value;
};

/** A date by its ISO date, a place or reference by its name */
function objectText(field: PostField, value: object): string {
  const start = Reflect.get(value, 'start');
  if (baseType(field.type) === 'date' && typeof start === 'string') return start.slice(0, 10);
  const name = Reflect.get(value, 'name');
  return typeof name === 'string' ? name : templateText(value);
}

/** One value as text, '' when it is left out */
function itemText(field: PostField, value: unknown): string {
  if (value === undefined || value === null || value === '') return '';
  if (field.uiPlugin === 'media') return '';
  if (baseType(field.type) === 'enum' && typeof value === 'string')
    return optionLabel(field, value);
  if (baseType(field.type) === 'number' && typeof value === 'number') {
    const max = schemaNumber(field, 'maximum');
    return max === undefined ? String(value) : `${value}/${max}`;
  }
  if (isObject(value)) return objectText(field, value);
  // A place without a name is a bare geohash
  if (baseType(field.type) === 'geo') return '';
  return templateText(value);
}

/** A field's value as text: lists joined with commas, cut at `ALT_VALUE_MAX` */
export function altValue(field: PostField, value: unknown): string {
  const items = Array.isArray(value) ? value : [value];
  const text = items
    .map((item) => itemText(field, item))
    .filter(Boolean)
    .join(', ');
  return cut(text.replace(/\s+/g, ' ').trim(), ALT_VALUE_MAX);
}
