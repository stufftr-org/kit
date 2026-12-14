/**
 * @stufftr/manifest/altDefault - The generated `alt` text (NIP-31) of an event whose manifest sets
 * no template (#476)
 *
 * The manifest's name, then the post's title (from `wikiConfig.titleTemplate`, else the first text
 * field), then the other fields shown in views (`view.order`, else field order) as `label: value`.
 * Each text value is cut at 140 characters; the whole line ends at a whole field before 280.
 * Values are written so any client reads them in any language: ratings as `4/5`, enum options by
 * label, dates as ISO dates, references and places by name; media and bare geohashes are left out.
 */

import { interpolateTemplate, templateFieldIds, templateText } from './template';
import type { EnumOption, FormData, NostrPostManifest, PostField } from './types';
import { baseType, schemaNumber } from './valueSchema';

/** Longest text of one value */
export const ALT_VALUE_MAX = 140;
/** Longest generated `alt` */
export const ALT_MAX = 280;

const cut = (text: string, max: number): string =>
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
  if (typeof value === 'object' && !Array.isArray(value)) return objectText(field, value);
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

const titleTemplateOf = (manifest: NostrPostManifest): string | undefined => {
  const config = Reflect.get(manifest, 'wikiConfig');
  const template =
    typeof config === 'object' && config !== null
      ? Reflect.get(config, 'titleTemplate')
      : undefined;
  return typeof template === 'string' ? template : undefined;
};

const shown = (field: PostField): boolean => field.visibility?.view !== 'hidden';

/** The fields in the order views show them */
function viewOrder(manifest: NostrPostManifest): PostField[] {
  const order = manifest.view?.order ?? [];
  const listed = order.flatMap((id) => manifest.fields.filter((f) => f.id === id));
  return [...listed, ...manifest.fields.filter((f) => !order.includes(f.id))];
}

/** The title and the fields it is made of */
function altTitle(manifest: NostrPostManifest, formData: FormData) {
  const template = titleTemplateOf(manifest);
  if (template) {
    return {
      title: cut(interpolateTemplate(template, formData), ALT_VALUE_MAX),
      used: templateFieldIds(template),
    };
  }
  const field = manifest.fields.find(
    (f) => f.type === 'string' && shown(f) && typeof formData[f.id] === 'string' && formData[f.id]
  );
  return field
    ? { title: altValue(field, formData[field.id]), used: [field.id] }
    : { title: '', used: [] };
}

/** The generated `alt` of a post's events; undefined when there is nothing to say */
export function generatedAlt(manifest: NostrPostManifest, formData: FormData): string | undefined {
  const name = manifest.metadata?.name?.trim() ?? '';
  const { title, used } = altTitle(manifest, formData);
  let alt = [name, title].filter(Boolean).join(': ');
  for (const field of viewOrder(manifest)) {
    if (used.includes(field.id) || !shown(field)) continue;
    const value = altValue(field, formData[field.id]);
    if (!value) continue;
    const part = `${field.metadata?.label ?? field.id}: ${value}`;
    const next = alt ? `${alt}; ${part}` : part;
    if (next.length > ALT_MAX) break;
    alt = next;
  }
  return alt || undefined;
}
