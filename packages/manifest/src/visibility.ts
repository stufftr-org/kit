/**
 * @stufftr/manifest/visibility - Fields shown only under a condition (#558)
 *
 * `visibility.edit` and `visibility.view` hold a fixed value, or a JSON Logic rule (the rules'
 * evaluator) over the values by field id and `constants`: true shows the field, false hides it.
 * A field its `edit` rule hides has no value: it isn't published and isn't required. A rule in a
 * group's field reads its row's values first, then the form's.
 *
 * `visibleManifest` answers the rules: everything that reads `visibility` works with the fixed
 * values it puts in their place.
 */

import { groupFields, groupRows, groupValue, isGroupField, rowLabel } from './groupFields';
import { derivedManifest } from './loader';
import { evaluateRule, truthy } from './rules';
import type { FormData, NostrPostManifest, PostField, VisibilityRule } from './types';

const isRule = (value: unknown): value is VisibilityRule =>
  typeof value === 'object' && value !== null;

/** A rule that can't be evaluated shows the field (the loader reports it) */
const holds = (rule: VisibilityRule, data: FormData): boolean => {
  const result = evaluateRule(rule, data);
  return !result.success || truthy(result.data);
};

const omit = (data: FormData, ids: ReadonlySet<string>): FormData =>
  ids.size === 0 ? data : Object.fromEntries(Object.entries(data).filter(([id]) => !ids.has(id)));

const withConstants = (manifest: NostrPostManifest, data: FormData): FormData => ({
  ...data,
  constants: manifest.constants ?? {},
});

/**
 * The fields whose `edit` rule hides them for these values. A hidden field's value doesn't count
 * in the other rules, so hiding one may hide the ones that depend on it.
 */
export function hiddenByRule(manifest: NostrPostManifest, formData: FormData): Set<string> {
  const conditional = manifest.fields.filter((field) => isRule(field.visibility?.edit));
  let hidden = new Set<string>();
  // Each round can hide one more link of a chain; rules that depend on each other stop here
  for (let round = 0; round <= conditional.length; round++) {
    const data = withConstants(manifest, omit(formData, hidden));
    const next = new Set(
      conditional
        .filter((field) => !holds(field.visibility?.edit as VisibilityRule, data))
        .map((field) => field.id)
    );
    if (next.size === hidden.size && [...next].every((id) => hidden.has(id))) break;
    hidden = next;
  }
  return hidden;
}

// Cache: the same answers give the same manifest, so elements holding it don't see a change
const answered = new WeakMap<NostrPostManifest, Map<string, NostrPostManifest>>();

/** Whether any field is shown by a rule */
export const hasVisibilityRules = (manifest: NostrPostManifest): boolean =>
  manifest.fields.some((f) => isRule(f.visibility?.edit) || isRule(f.visibility?.view));

/** The manifest with its visibility rules answered for these values; itself when it has none */
export function visibleManifest(
  manifest: NostrPostManifest,
  formData: FormData
): NostrPostManifest {
  const { fields } = manifest;
  if (!hasVisibilityRules(manifest)) return manifest;
  const hidden = hiddenByRule(manifest, formData);
  const data = withConstants(manifest, omit(formData, hidden));
  const shownInView = (field: PostField) =>
    !isRule(field.visibility?.view) || holds(field.visibility.view, data);
  const key = fields.map((f) => `${hidden.has(f.id) ? 0 : 1}${shownInView(f) ? 1 : 0}`).join();
  const known = answered.get(manifest) ?? new Map<string, NostrPostManifest>();
  answered.set(manifest, known);
  const found = known.get(key);
  if (found) return found;
  const made = derivedManifest(manifest, {
    ...manifest,
    fields: fields.map((field) => {
      const { edit, view } = field.visibility ?? {};
      if (!isRule(edit) && !isRule(view)) return field;
      return {
        ...field,
        visibility: {
          ...field.visibility,
          ...(isRule(edit) ? { edit: hidden.has(field.id) ? 'hidden' : 'visible' } : {}),
          ...(isRule(view) ? { view: shownInView(field) ? 'visible' : 'hidden' } : {}),
        },
      };
    }),
  });
  known.set(key, made);
  return made;
}

/** No value in a group's row: nothing, an empty text or an empty list */
const isBlank = (value: unknown): boolean =>
  value === undefined ||
  value === null ||
  value === '' ||
  (Array.isArray(value) && value.length === 0);

/** A group's value as published: without empty values, rows with none, and hidden fields' values */
function publishedGroup(field: PostField, value: unknown, formData: FormData): unknown {
  // Not a group's value at all: left for the validation to say
  if (!isBlank(value) && typeof value !== 'object') return value;
  const fields = [...groupFields(field)];
  const rows = groupRows(value).flatMap((row) => {
    const manifest = { id: field.id, version: '1', fields };
    const hidden = hiddenByRule(manifest, { ...formData, ...row });
    const entries = fields.flatMap((sub) => {
      const raw = hidden.has(sub.id) || !Object.hasOwn(row, sub.id) ? undefined : row[sub.id];
      const cell = isGroupField(sub) ? publishedGroup(sub, raw, { ...formData, ...row }) : raw;
      return isBlank(cell) ? [] : [[sub.id, cell] as const];
    });
    return entries.length ? [Object.fromEntries(entries)] : [];
  });
  return rows.length ? groupValue(field, rows) : undefined;
}

/** The fields a group's rows lack though they're required while their rule shows them */
export function groupRequiredErrors(field: PostField, formData: FormData): string[] {
  const fields = groupFields(field).filter(
    (sub) => sub.required === true && isRule(sub.visibility?.edit)
  );
  if (fields.length === 0) return [];
  const several = field.type === 'object[]';
  return groupRows(formData[field.id]).flatMap((row, i) => {
    const manifest = { id: field.id, version: '1', fields: [...groupFields(field)] };
    const hidden = hiddenByRule(manifest, { ...formData, ...row });
    return fields
      .filter((sub) => !hidden.has(sub.id) && isBlank(row[sub.id]))
      .map((sub) => rowLabel(sub.metadata?.label || sub.id, several ? i : undefined));
  });
}

/**
 * The values a post is made of: without those of fields a rule hides, groups without empty rows.
 * The same object when there is nothing to leave out.
 */
export function publishedFormData(manifest: NostrPostManifest, formData: FormData): FormData {
  const data = omit(formData, hiddenByRule(manifest, formData));
  const groups = manifest.fields.filter((f) => isGroupField(f) && data[f.id] !== undefined);
  if (groups.length === 0) return data;
  const values = new Map(groups.map((f) => [f.id, publishedGroup(f, data[f.id], data)]));
  return Object.fromEntries(
    Object.entries(data).flatMap(([id, value]) => {
      if (!values.has(id)) return [[id, value]];
      const group = values.get(id);
      return group === undefined ? [] : [[id, group]];
    })
  );
}
