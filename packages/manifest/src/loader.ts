/**
 * @stufftr/manifest/loader - Reading a manifest: format 2 only (ADR-0007, #651)
 *
 * `loadManifest(json)` checks a manifest as published (JSON, e.g. a NIP-78 event's content) and
 * expands its short forms (#557 item 28): a field's `type` from its schema when it has none, its
 * `rules` collected into the manifest's `rules`. Every problem is an issue with a severity
 * (#557 item 24):
 *
 * - `fatal`: not a manifest of this format; there is nothing to show (views fall back to plain)
 * - `event`: something that changes the events (`mapTo`, the value's schema, `required`, rules):
 *   composers refuse the manifest (`canCompose`), views still show it
 * - `presentation`: labels, a plugin's static input, views: shown with fallbacks
 * - `warning`: allowed, but likely a mistake (a field with both `type` and its own schema)
 *
 * The manifest editor shows all of them. Results are cached per object.
 */

import type { JsonSchema } from '@stufftr/core/helpers/jsonSchema';
import { createRegistry } from '@stufftr/core/helpers/registry';
import { FORMAT_DEFS_ID } from './formatDefs';
import { ADVANCED_CODES, kindIssues } from './kindPolicy';
import { type ActionContract, actionIssues } from './manifestActions';
import { resolveManifest } from './manifestInheritance';
import { bareRefIssues } from './manifestRefs';
import { MANIFEST_SCHEMA, partialManifestSchema } from './manifestSchema';
import { checkRule } from './rules';
import { ruleObjectIssues } from './ruleWarnings';
import { unsafePatterns } from './schemaPatterns';
import { type SchemaIssue, schemaIsUsable, validateValue } from './schemaValidation';
import { structureIssues } from './structureIssues';
import {
  type Aggregation,
  type FieldInput,
  type FieldType,
  MANIFEST_FORMAT,
  type ManifestRule,
  type NostrPostManifest,
  type PostField,
} from './types';
import { replacesShortForm } from './valueSchema';

export type IssueSeverity = 'fatal' | 'event' | 'presentation' | 'warning';

export interface ManifestIssue {
  severity: IssueSeverity;
  /**
   * What: `format` (not format 2), `schema` (a key fails the format's schema, `keyword`),
   * `duplicate-id`, `rule` (an operator outside the subset), `type-and-schema`,
   * `plugin-type` (the plugin doesn't take the field's type), `plugin-input`, `part` (a package's key),
   * `action-trigger`, `action-input`, `action-output`, `action-unavailable` (`manifestActions`),
   * `kind-restricted`, `d-restricted` (`kindPolicy`: lifted in advanced mode),
   * `bare-ref` (a reference to another manifest by bare id, not pinned to its author),
   * `rule-object` (a rule compares an object-valued field as a whole, `ruleWarnings`),
   * `schema-ref` (a field's schema has a `$ref` cycle or one to nothing, `schemaRefs`),
   * `schema-pattern` (a `pattern` too long, not compiling or backtracking badly, `schemaPatterns`;
   * `detail`: the problem)
   */
  code: string;
  /** Where, as a JSON pointer into the manifest (`/fields/2/mapTo`) */
  path: string;
  /** For `schema`, `plugin-input` and `part`: the failing JSON Schema keyword and its value */
  keyword?: string;
  limit?: unknown;
  /** For `rule`: the unknown operator; for `duplicate-id`: the id */
  detail?: string;
}

export interface LoadedManifest {
  /** The expanded manifest; undefined after a fatal issue */
  manifest?: NostrPostManifest;
  issues: ManifestIssue[];
}

/** What the loader needs to know of a field plugin (a `FieldPlugin` has it) */
export interface LoaderPlugin {
  type: FieldType | FieldType[];
  /** Its contract: `{ value, ...options }` */
  input?: JsonSchema;
}

export interface LoadOptions {
  /** The field plugin registered under a `uiPlugin` id, to check it takes the field's type */
  plugin?: (id: string) => LoaderPlugin | undefined;
  /** The action registered under an id, to check declared actions' contracts (#598) */
  action?: (id: string) => ActionContract | undefined;
}

/** A package's part of the format: the top-level keys it owns, checked by their schema */
export interface ManifestPart {
  /** The package, e.g. `wiki` */
  id: string;
  keys: Readonly<Record<string, JsonSchema>>;
  /** How bad a failing key is; default `event` */
  severity?: Exclude<IssueSeverity, 'fatal' | 'warning'>;
}

// Module state: the packages' parts of the format
const parts = createRegistry<ManifestPart>();

// The issues found in each manifest `loadManifest` returned
const issuesOf = new WeakMap<NostrPostManifest, ManifestIssue[]>();

// Each manifest `loadManifest` returned as written, before expansion: what `extends` merges
const writtenOf = new WeakMap<NostrPostManifest, NostrPostManifest>();

// Cache: a manifest object is loaded once, until a package registers its part of the format
let loaded = new WeakMap<object, LoadedManifest>();

/**
 * Registers a package's keys (#557 item 6); returns the function that removes them. Manifests
 * loaded before are loaded again (a package registering late, e.g. loaded on demand, #651)
 */
export const registerManifestPart = (part: ManifestPart): (() => void) => parts.register(part);

/** Calls `listener` when a package registers or removes its part (other caches clear then) */
export const onManifestPartsChange = (listener: () => void): (() => void) =>
  parts.onChange(listener);

parts.onChange(() => {
  loaded = new WeakMap();
});

/** Severity of a schema issue by where it is */
const severityAt = (path: string): IssueSeverity => {
  if (/^\/(id|version|fields)?$/.test(path) || /^\/fields\/\d+$/.test(path)) return 'event';
  if (/^\/fields\/\d+\/(metadata|visibility)/.test(path)) return 'presentation';
  if (/^\/fields\//.test(path)) return 'event';
  if (/^\/(rules|publishFormats|extends|constants)/.test(path)) return 'event';
  return 'presentation';
};

const schemaIssues = (issues: SchemaIssue[], prefix = ''): ManifestIssue[] =>
  issues.map((issue) => ({
    severity: severityAt(prefix + issue.location),
    code: 'schema',
    path: prefix + issue.location,
    keyword: issue.keyword,
    ...(issue.limit === undefined ? {} : { limit: issue.limit }),
  }));

/** The short form a schema stands for (`type`), for a field written with only its schema */
export function typeFromSchema(schema: unknown): FieldType {
  if (typeof schema !== 'object' || schema === null) return 'string';
  const s = schema as Record<string, unknown>;
  const ref = typeof s.$ref === 'string' ? s.$ref : '';
  const def = ref.startsWith(`${FORMAT_DEFS_ID}#/$defs/`) ? ref.split('/').pop() : undefined;
  if (def === 'geo' || def === 'ref' || def === 'date' || def === 'profile') return def;
  if (Array.isArray(s.enum)) return 'enum';
  const type = Array.isArray(s.type) ? s.type[0] : s.type;
  if (type === 'array') {
    const item = typeFromSchema(s.items);
    return (item.endsWith('[]') ? item : `${item}[]`) as FieldType;
  }
  if (type === 'number' || type === 'integer') return 'number';
  if (type === 'boolean') return 'boolean';
  if (type === 'object') return 'object';
  return 'string';
}

const duplicates = (ids: readonly string[], path: string): ManifestIssue[] =>
  ids
    .filter((id, i) => ids.indexOf(id) !== i)
    .map((id) => ({ severity: 'event', code: 'duplicate-id', path, detail: id }));

function ruleIssues(rules: readonly ManifestRule[], path: string): ManifestIssue[] {
  return rules.flatMap((rule, i) => {
    const checked = checkRule(rule.check);
    return checked.success
      ? []
      : [
          {
            severity: 'event',
            code: 'rule',
            path: `${path}/${i}/check`,
            detail: checked.error.operator,
          },
        ];
  });
}

/** The field's static input against its plugin's contract (the value's schema is the field's own) */
function inputIssues(input: FieldInput, contract: JsonSchema, i: number): ManifestIssue[] {
  const { value: _value, ...staticInput } = input;
  const checked = validateValue(staticInput, contract);
  if (checked.success) return [];
  return checked.error
    .filter((e) => e.location !== '/value')
    .map((issue) => ({
      severity: 'presentation' as const,
      code: 'plugin-input',
      path: `/fields/${i}/input${issue.location}`,
      keyword: issue.keyword,
      ...(issue.limit === undefined ? {} : { limit: issue.limit }),
    }));
}

/** A field against its plugin: the plugin takes its type, its input fits the plugin's contract */
function fieldPluginIssues(field: PostField, i: number, plugin: LoaderPlugin): ManifestIssue[] {
  const issues: ManifestIssue[] = [];
  if (![plugin.type].flat().includes(field.type)) {
    issues.push({ severity: 'event', code: 'plugin-type', path: `/fields/${i}/uiPlugin` });
  }
  if (plugin.input && field.input) issues.push(...inputIssues(field.input, plugin.input, i));
  return issues;
}

/**
 * A manifest's fields against the field plugins registered now (`getField` of
 * `@stufftr/plugins`), also for a manifest written in code: `plugin-type`, `plugin-input`
 */
export const pluginIssues = (
  manifest: NostrPostManifest,
  plugin: (id: string) => LoaderPlugin | undefined
): ManifestIssue[] =>
  manifest.fields.flatMap((field, i) => {
    const found = plugin(field.uiPlugin);
    return found ? fieldPluginIssues(field, i, found) : [];
  });

function expandField(field: PostField, i: number, options: LoadOptions, issues: ManifestIssue[]) {
  const given = field.input?.value?.schema;
  const written = field as Partial<PostField>;
  if (written.type !== undefined && given !== undefined && replacesShortForm(field)) {
    issues.push({ severity: 'warning', code: 'type-and-schema', path: `/fields/${i}` });
  }
  if (given !== undefined && !schemaIsUsable(given)) {
    issues.push({ severity: 'event', code: 'schema-ref', path: `/fields/${i}/input/value/schema` });
  }
  for (const { path, problem } of unsafePatterns(given)) {
    const at = `/fields/${i}/input/value/schema${path}`;
    issues.push({ severity: 'event', code: 'schema-pattern', path: at, detail: problem });
  }
  const type = written.type ?? typeFromSchema(given);
  const plugin = options.plugin?.(field.uiPlugin);
  if (plugin) issues.push(...fieldPluginIssues({ ...field, type }, i, plugin));
  return type === written.type ? field : { ...field, type };
}

function aggregateNames(manifest: NostrPostManifest): string[] {
  return (manifest.view?.sections ?? []).flatMap((section) =>
    (section.aggregate ?? []).map((a: Aggregation) => a.as)
  );
}

function formulaIssues(manifest: NostrPostManifest): ManifestIssue[] {
  return (manifest.view?.sections ?? []).flatMap((section, s) =>
    (section.aggregate ?? []).flatMap((a, i) => {
      if (!('formula' in a)) return [];
      const checked = checkRule(a.formula);
      return checked.success
        ? []
        : [
            {
              severity: 'presentation' as const,
              code: 'rule',
              path: `/view/sections/${s}/aggregate/${i}/formula`,
              detail: checked.error.operator,
            },
          ];
    })
  );
}

function partIssues(raw: Record<string, unknown>): ManifestIssue[] {
  return parts.list().flatMap((part) =>
    Object.entries(part.keys).flatMap(([key, schema]) => {
      if (raw[key] === undefined) return [];
      const checked = validateValue(raw[key], schema);
      return checked.success
        ? []
        : checked.error.map((issue) => ({
            severity: part.severity ?? 'event',
            code: 'part',
            path: `/${key}${issue.location}`,
            keyword: issue.keyword,
            detail: part.id,
            ...(issue.limit === undefined ? {} : { limit: issue.limit }),
          }));
    })
  );
}

/** What's wrong with a manifest once its short forms are expanded */
const builtIssues = (
  manifest: NostrPostManifest,
  record: Record<string, unknown>,
  options: LoadOptions,
  wellFormed: boolean
): ManifestIssue[] => {
  const rules = manifest.rules ?? [];
  const presentation = (issue: ManifestIssue): ManifestIssue => ({
    ...issue,
    severity: 'presentation',
  });
  return [
    ...duplicates(
      manifest.fields.map((f) => f.id),
      '/fields'
    ),
    ...duplicates(
      rules.map((r) => r.id),
      '/rules'
    ),
    ...duplicates(
      (manifest.actions ?? []).map((a) => a.id),
      '/actions'
    ),
    ...actionIssues(manifest, options.action),
    ...kindIssues(manifest),
    ...duplicates(
      (manifest.view?.sections ?? []).map((s) => s.id),
      '/view/sections'
    ).map(presentation),
    ...duplicates(aggregateNames(manifest), '/view/sections').map(presentation),
    ...ruleIssues(rules, '/rules'),
    ...ruleObjectIssues(manifest),
    ...formulaIssues(manifest),
    ...partIssues(record),
    ...bareRefIssues(manifest),
    ...(wellFormed ? structureIssues(manifest) : []),
  ];
};

/** Reads a manifest as published: checked, its short forms expanded (see the module's doc) */
export function loadManifest(raw: unknown, options: LoadOptions = {}): LoadedManifest {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { issues: [{ severity: 'fatal', code: 'format', path: '' }] };
  }
  const checksRegistry = options.plugin !== undefined || options.action !== undefined;
  const cached = checksRegistry ? undefined : loaded.get(raw);
  if (cached) return cached;
  const record = raw as Record<string, unknown>;
  if (record.format !== MANIFEST_FORMAT) {
    return { issues: [{ severity: 'fatal', code: 'format', path: '/format' }] };
  }
  // A manifest that `extends` others is checked and expanded once they're merged in
  if (record.extends !== undefined) return remember(raw, loadPartial(raw as NostrPostManifest));
  const checked = validateValue(raw, MANIFEST_SCHEMA);
  const issues = checked.success ? [] : schemaIssues(checked.error);
  if (!Array.isArray(record.fields) || typeof record.id !== 'string') {
    return { issues: [...issues, { severity: 'fatal', code: 'format', path: '/fields' }] };
  }
  const written = raw as NostrPostManifest;
  const fields = written.fields.map((field, i) => expandField(field, i, options, issues));
  const fieldRules = fields.flatMap((field) =>
    (field.rules ?? []).map((rule) => ({ ...rule, field: field.id }))
  );
  const rules = [...(written.rules ?? []), ...fieldRules];
  const manifest: NostrPostManifest = {
    ...written,
    fields,
    ...(rules.length > 0 ? { rules } : {}),
  };
  issues.push(...builtIssues(manifest, record, options, checked.success));
  writtenOf.set(manifest, written);
  const result = { manifest, issues };
  return checksRegistry ? track(result) : remember(raw, result);
}

const track = (result: LoadedManifest): LoadedManifest => {
  if (result.manifest) issuesOf.set(result.manifest, result.issues);
  return result;
};

const remember = (raw: object, result: LoadedManifest): LoadedManifest => {
  loaded.set(raw, result);
  return track(result);
};

/**
 * A manifest that `extends` others, as written: only what it has is checked (each field needs
 * its `id`, the rest may come from a parent), nothing is expanded. `resolveLoaded` merges it onto
 * its parents and loads the result (#651).
 */
function loadPartial(written: NostrPostManifest): LoadedManifest {
  const checked = validateValue(written, partialManifestSchema());
  const issues = [
    ...(checked.success ? [] : schemaIssues(checked.error)),
    ...partIssues(written as unknown as Record<string, unknown>),
    ...bareRefIssues(written),
  ];
  writtenOf.set(written, written);
  return { manifest: written, issues };
}

/** A manifest as written, without what the loader collected (its fields' rules) */
function writtenForm(manifest: NostrPostManifest): NostrPostManifest {
  const known = writtenOf.get(manifest);
  if (known) return known;
  const own = manifest.rules?.filter((rule) => rule.field === undefined);
  const { rules: _rules, ...rest } = manifest;
  return own?.length ? { ...rest, rules: own } : rest;
}

/**
 * A child manifest merged onto its (resolved) parent, then checked and expanded as one manifest
 * (#651): a child may override only a label, and the result's issues are the merged manifest's.
 * Without `parent`, the child on its own (its parents weren't found). Also for manifests written
 * in code.
 */
export function resolveLoaded(
  child: NostrPostManifest,
  parent?: NostrPostManifest,
  options?: LoadOptions
): NostrPostManifest {
  const own = writtenForm(child);
  const { extends: _extends, ...alone } = own;
  const merged = parent ? resolveManifest(own, writtenForm(parent)) : alone;
  // As JSON: merging leaves keys with no value, which JSON Schema can't check
  const json = JSON.parse(JSON.stringify({ ...merged, format: MANIFEST_FORMAT })) as object;
  return loadManifest(json, options).manifest ?? merged;
}

/** The issues `loadManifest` found in a manifest it returned; none for a manifest written in code */
export const loadIssues = (manifest: NostrPostManifest): readonly ManifestIssue[] =>
  issuesOf.get(manifest) ?? [];

/**
 * A copy of a loaded manifest (e.g. with settings the user hasn't agreed to withheld) keeps the
 * issues found in the original, so a composer still refuses what the original couldn't publish
 */
export function derivedManifest(
  original: NostrPostManifest,
  copy: NostrPostManifest
): NostrPostManifest {
  const issues = issuesOf.get(original);
  if (issues && copy !== original) issuesOf.set(copy, issues);
  return copy;
}

/**
 * Whether a composer may publish with a manifest: none of the issues `loadManifest` found changes
 * the events (`fatal`, `event`). A viewer shows it anyway, leniently.
 */
export const composable = (manifest: NostrPostManifest): boolean =>
  composeIssues(manifest).length === 0;

const REGISTRY_CODES = new Set(['plugin-type', 'plugin-input', 'action-input', 'action-output']);

/** What a composer checks against the app's registries, and the app's mode */
export interface ComposeRegistries {
  plugin?: (id: string) => LoaderPlugin | undefined;
  action?: (id: string) => ActionContract | undefined;
  /** Advanced mode: any kind, and a custom `d` on kind 30078 (`kindPolicy`, #598) */
  advanced?: boolean;
}

/**
 * What keeps a composer from publishing with a manifest: the issues `loadManifest` found that
 * change the events, and with `registries` its fields and declared actions against the plugins
 * and actions registered now (a plain function is the field plugins')
 */
export const composeIssues = (
  manifest: NostrPostManifest,
  registries?: ComposeRegistries | ((id: string) => LoaderPlugin | undefined)
): ManifestIssue[] => {
  const { plugin, action, advanced } =
    typeof registries === 'function'
      ? { plugin: registries, action: undefined, advanced: false }
      : (registries ?? {});
  const checked = plugin !== undefined || action !== undefined;
  return [
    ...loadIssues(manifest).filter(
      (issue) => (!checked || !REGISTRY_CODES.has(issue.code)) && !ADVANCED_CODES.has(issue.code)
    ),
    // Also for a manifest written in code, which the loader never saw
    ...kindIssues(manifest),
    ...(issuesOf.has(manifest) ? [] : structureIssues(manifest)),
    ...(plugin ? pluginIssues(manifest, plugin) : []),
    ...(action ? actionIssues(manifest, action).filter((i) => REGISTRY_CODES.has(i.code)) : []),
  ]
    .filter((issue) => issue.severity === 'fatal' || issue.severity === 'event')
    .filter((issue) => !advanced || !ADVANCED_CODES.has(issue.code));
};

/** Whether a composer may publish with it: loaded, and nothing wrong that changes the events */
export const canCompose = (result: LoadedManifest, options: { advanced?: boolean } = {}): boolean =>
  result.manifest !== undefined &&
  !result.issues.some(
    (issue) =>
      (issue.severity === 'fatal' || issue.severity === 'event') &&
      !(options.advanced && ADVANCED_CODES.has(issue.code))
  );

/** Parses JSON text (a NIP-78 event's content) and loads it */
export function loadManifestJson(text: string, options?: LoadOptions): LoadedManifest {
  try {
    return loadManifest(JSON.parse(text), options);
  } catch {
    return { issues: [{ severity: 'fatal', code: 'format', path: '' }] };
  }
}
