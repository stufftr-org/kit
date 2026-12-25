/**
 * @stufftr/manifest/loaderFields - Checking and expanding a manifest's fields when it loads
 * (`loader`): the short form `type`, value schemas, the plugins' contracts, visibility rules, and
 * the same for the fields of a group (#558)
 */

import type { JsonSchema } from '@stufftr/core/helpers/jsonSchema';
import { typeFromSchema } from './fieldType';
import { GROUP_PLUGIN } from './groupFields';
import type { LoaderPlugin, LoadOptions, ManifestIssue } from './loader';
import { checkRule } from './rules';
import { unsafePatterns } from './schemaPatterns';
import { schemaIsUsable, validateValue } from './schemaValidation';
import type { FieldInput, NostrPostManifest, PostField } from './types';
import { replacesShortForm } from './valueSchema';

/** The field's static input against its plugin's contract (the value's schema is the field's own) */
function inputIssues(input: FieldInput, contract: JsonSchema, path: string): ManifestIssue[] {
  const { value: _value, ...staticInput } = input;
  const checked = validateValue(staticInput, contract);
  if (checked.success) return [];
  return checked.error
    .filter((e) => e.location !== '/value')
    .map((issue) => ({
      severity: 'presentation' as const,
      code: 'plugin-input',
      path: `${path}/input${issue.location}`,
      keyword: issue.keyword,
      ...(issue.limit === undefined ? {} : { limit: issue.limit }),
    }));
}

/** A field against its plugin: the plugin takes its type, its input fits the plugin's contract */
function fieldPluginIssues(field: PostField, path: string, plugin: LoaderPlugin): ManifestIssue[] {
  const issues: ManifestIssue[] = [];
  if (![plugin.type].flat().includes(field.type)) {
    issues.push({ severity: 'event', code: 'plugin-type', path: `${path}/uiPlugin` });
  }
  if (plugin.input && field.input) issues.push(...inputIssues(field.input, plugin.input, path));
  return issues;
}

/** A group's fields as written; undefined for other fields */
const writtenGroupFields = (field: PostField): readonly PostField[] | undefined => {
  const fields = field.uiPlugin === GROUP_PLUGIN ? field.input?.fields : undefined;
  return Array.isArray(fields) ? (fields as PostField[]) : undefined;
};

const pluginIssuesAt = (
  fields: readonly PostField[],
  plugin: (id: string) => LoaderPlugin | undefined,
  path: string
): ManifestIssue[] =>
  fields.flatMap((field, i) => {
    const at = `${path}/${i}`;
    const found = plugin(field.uiPlugin);
    return [
      ...(found
        ? fieldPluginIssues({ ...field, type: field.type ?? typeFromSchema(undefined) }, at, found)
        : []),
      ...pluginIssuesAt(writtenGroupFields(field) ?? [], plugin, `${at}/input/fields`),
    ];
  });

/**
 * A manifest's fields against the field plugins registered now (`getField` of
 * `@stufftr/plugins`), also for a manifest written in code: `plugin-type`, `plugin-input`
 */
export const pluginIssues = (
  manifest: NostrPostManifest,
  plugin: (id: string) => LoaderPlugin | undefined
): ManifestIssue[] => pluginIssuesAt(manifest.fields, plugin, '/fields');

/** Rules in a field's `visibility` outside the subset: one that hides a value changes the event */
function visibilityIssues(field: PostField, path: string): ManifestIssue[] {
  return (['edit', 'view'] as const).flatMap((side) => {
    const checked = checkRule(field.visibility?.[side]);
    return checked.success
      ? []
      : [
          {
            severity: side === 'edit' ? ('event' as const) : ('presentation' as const),
            code: 'rule',
            path: `${path}/visibility/${side}`,
            detail: checked.error.operator,
          },
        ];
  });
}

/** A field with its short form expanded, its issues added to `issues`; a group's fields too */
export function expandField(
  field: PostField,
  path: string,
  options: LoadOptions,
  issues: ManifestIssue[]
): PostField {
  const given = field.input?.value?.schema;
  const written = field as Partial<PostField>;
  if (written.type !== undefined && given !== undefined && replacesShortForm(field)) {
    issues.push({ severity: 'warning', code: 'type-and-schema', path });
  }
  if (given !== undefined && !schemaIsUsable(given)) {
    issues.push({ severity: 'event', code: 'schema-ref', path: `${path}/input/value/schema` });
  }
  for (const { path: inSchema, problem } of unsafePatterns(given)) {
    const at = `${path}/input/value/schema${inSchema}`;
    issues.push({ severity: 'event', code: 'schema-pattern', path: at, detail: problem });
  }
  issues.push(...visibilityIssues(field, path));
  const type = written.type ?? typeFromSchema(given);
  const plugin = options.plugin?.(field.uiPlugin);
  if (plugin) issues.push(...fieldPluginIssues({ ...field, type }, path, plugin));

  const inner = writtenGroupFields(field)?.map((sub, i) =>
    expandField(sub, `${path}/input/fields/${i}`, options, issues)
  );
  const unchanged =
    type === written.type && (inner?.every((f, i) => f === writtenGroupFields(field)?.[i]) ?? true);
  if (unchanged) return field;
  return { ...field, type, ...(inner ? { input: { ...field.input, fields: inner } } : {}) };
}
