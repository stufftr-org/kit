/**
 * @stufftr/manifest/dashboard - Dashboards (#458, ADR-0016, ADR-0022): a tree of components on a
 * page, as data
 *
 * A manifest with `root` instead of `fields`. Each node names a component by registry id
 * (ADR-0010), gives it `input` (fixed values, or `{ "$bind": "<state key>" }`), says where its
 * `output` goes (a state key) and when it's `visible` (JSON Logic), and holds `children` in the
 * component's slots. `state` declares the values the components share, each by a JSON Schema.
 *
 * `loadDashboard` checks one from anywhere (Nostr, a page, an editor): what can't be used is left
 * out with an issue, so whoever renders the result needs no checks. Nothing in it is executed.
 */

import type { JsonSchema } from '@stufftr/core/helpers/jsonSchema';
import type { ManifestIssue } from './loader';
import { checkRule } from './rules';
import { unsafePatterns } from './schemaPatterns';
import { schemaIsUsable, validateValue } from './schemaValidation';
import { MANIFEST_FORMAT, type VisibilityRule } from './types';

/** A component in a dashboard */
export interface DashboardNode {
  /** The component's registry id */
  component: string;
  id?: string;
  /** The slot of the parent's component it goes in */
  slot?: string;
  /** Its inputs by name; `{ "$bind": "<state key>" }` anywhere in a value follows the state */
  input?: Readonly<Record<string, unknown>>;
  /** The state key each of its outputs is written to */
  output?: Readonly<Record<string, string>>;
  /** JSON Logic over `state.*`, `screen.*`, `user.*`; shown while true */
  visible?: VisibilityRule;
  children?: readonly DashboardNode[];
}

export interface Dashboard {
  format?: typeof MANIFEST_FORMAT;
  id: string;
  version: string;
  /** Dashboards this one builds on (addresses): their state and root, unless it has its own */
  extends?: string | string[];
  metadata?: { name?: string; description?: string; tags?: string[] };
  /** The shared values by key; a schema's `default` is where one starts */
  state?: Readonly<Record<string, JsonSchema>>;
  /** Missing only while `extends` isn't resolved */
  root?: DashboardNode;
}

export interface LoadedDashboard {
  /** The usable part; undefined after a fatal issue */
  dashboard?: Dashboard;
  issues: ManifestIssue[];
}

/** What the check needs to know of a component (a `Component` of `@stufftr/plugins` has it) */
export interface ComponentContract {
  input?: JsonSchema;
  output?: JsonSchema;
}

export interface DashboardOptions {
  /** The component registered under an id, to check names and inputs */
  component?: (id: string) => ComponentContract | undefined;
}

/** Limits for dashboards from anyone */
export const MAX_DASHBOARD_TEXT = 200_000;
export const MAX_DASHBOARD_NODES = 300;
export const MAX_DASHBOARD_DEPTH = 30;

const text = { type: 'string' };
const named = { type: 'string', minLength: 1 };

const DASHBOARD_SCHEMA: JsonSchema = {
  type: 'object',
  required: ['format', 'id', 'version'],
  properties: {
    format: { const: MANIFEST_FORMAT },
    id: named,
    version: named,
    extends: { anyOf: [named, { type: 'array', items: named, minItems: 1 }] },
    metadata: {
      type: 'object',
      properties: { name: text, description: text, tags: { type: 'array', items: text } },
    },
    state: { type: 'object', additionalProperties: { type: ['object', 'boolean'] } },
    root: { type: 'object' },
  },
};

const NODE_SCHEMA: JsonSchema = {
  type: 'object',
  required: ['component'],
  properties: {
    component: named,
    id: named,
    slot: text,
    input: { type: 'object' },
    output: { type: 'object', additionalProperties: named },
    children: { type: 'array' },
  },
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Whether a loaded JSON object is a dashboard rather than a manifest of fields */
export const isDashboard = (raw: unknown): boolean =>
  isRecord(raw) && raw.root !== undefined && raw.fields === undefined;

/** The state key a value is bound to: `{ "$bind": "genre" }`; undefined for other values */
export const boundKey = (value: unknown): string | undefined =>
  isRecord(value) && typeof value.$bind === 'string' && Object.keys(value).length === 1
    ? value.$bind
    : undefined;

/** Every `{ "$bind": … }` in a value, with where it is (a JSON pointer) */
function bindingsIn(value: unknown, path = ''): { path: string; value: unknown }[] {
  if (Array.isArray(value)) return value.flatMap((item, i) => bindingsIn(item, `${path}/${i}`));
  if (!isRecord(value)) return [];
  if (Object.hasOwn(value, '$bind')) return [{ path, value }];
  return Object.entries(value).flatMap(([key, item]) =>
    bindingsIn(item, `${path}/${key.replaceAll('~', '~0').replaceAll('/', '~1')}`)
  );
}

const issue = (code: string, path: string, more: Partial<ManifestIssue> = {}): ManifestIssue => ({
  severity: 'presentation',
  code,
  path,
  ...more,
});

const fatal = (code: string, path: string): LoadedDashboard => ({
  issues: [{ severity: 'fatal', code, path }],
});

const schemaIssuesOf = (value: unknown, schema: JsonSchema, code: string, path: string) => {
  const checked = validateValue(value, schema);
  return checked.success
    ? []
    : checked.error.map(({ location, keyword, limit }) =>
        issue(code, `${path}${location}`, {
          keyword,
          ...(limit === undefined ? {} : { limit }),
        })
      );
};

/** What a check of the nodes carries along */
interface Walk {
  state: Readonly<Record<string, JsonSchema>>;
  options: DashboardOptions;
  issues: ManifestIssue[];
  ids: Set<string>;
  nodes: number;
}

const within = (path: string, parent: string): boolean =>
  path === parent || path.startsWith(`${parent}/`);

/** Keywords that fail on an object because of a value inside it */
const COMBINING = new Set(['anyOf', 'oneOf', 'not', 'contains', 'const', 'enum']);

/**
 * A node's input against its component's contract. A bound value isn't checked there (it's the
 * state's schema that says what it may be), nor is what fails only because of it.
 */
function contractIssues(node: DashboardNode, path: string, walk: Walk): ManifestIssue[] {
  if (!walk.options.component) return [];
  const contract = walk.options.component(node.component);
  if (!contract)
    return [issue('unknown-component', `${path}/component`, { detail: node.component })];
  const input = node.input ?? {};
  const bound = bindingsIn(input).map((b) => `${path}/input${b.path}`);
  const known = isRecord(contract.input) ? contract.input.properties : undefined;
  const outputs = isRecord(contract.output) ? contract.output.properties : undefined;
  const unknownNames = (names: string[], given: unknown, key: string) =>
    names
      .filter((name) => !isRecord(given) || !Object.hasOwn(given, name))
      .map((name) => issue(`unknown-${key}`, `${path}/${key}/${name}`, { detail: name }));
  return [
    ...unknownNames(Object.keys(input), known, 'input'),
    ...unknownNames(Object.keys(node.output ?? {}), outputs, 'output'),
    ...schemaIssuesOf(input, contract.input ?? true, 'component-input', `${path}/input`).filter(
      (found) =>
        !bound.some(
          (at) =>
            within(found.path, at) || (COMBINING.has(found.keyword ?? '') && within(at, found.path))
        )
    ),
  ];
}

function bindingIssues(node: DashboardNode, path: string, walk: Walk): ManifestIssue[] {
  const has = (key: string) => Object.hasOwn(walk.state, key);
  const inputs = bindingsIn(node.input).flatMap(({ path: at, value }) => {
    const key = boundKey(value);
    if (key === undefined) return [issue('bind', `${path}/input${at}`)];
    return has(key) ? [] : [issue('unknown-state', `${path}/input${at}`, { detail: key })];
  });
  const outputs = Object.entries(node.output ?? {}).flatMap(([name, key]) =>
    has(key) ? [] : [issue('unknown-state', `${path}/output/${name}`, { detail: key })]
  );
  return [...inputs, ...outputs];
}

/** The variables a visibility rule may read */
const VARIABLE = /^(state|screen|user)\./;

function variablesIn(rule: unknown): string[] {
  if (Array.isArray(rule)) return rule.flatMap(variablesIn);
  if (!isRecord(rule)) return [];
  const own = Object.hasOwn(rule, 'var') ? [String([rule.var].flat()[0])] : [];
  return [...own, ...Object.values(rule).flatMap(variablesIn)];
}

function visibleIssues(rule: unknown, path: string, walk: Walk): ManifestIssue[] {
  const checked = checkRule(rule);
  if (!checked.success) return [issue('rule', path, { detail: checked.error.operator })];
  return variablesIn(rule).flatMap((name) => {
    if (!VARIABLE.test(name)) return [issue('rule-variable', path, { detail: name })];
    const [scope, key = ''] = name.split('.');
    return scope === 'state' && !Object.hasOwn(walk.state, key)
      ? [issue('unknown-state', path, { detail: key })]
      : [];
  });
}

/** A node with only what can be used, its problems added to the walk's issues */
function cleanNode(
  raw: unknown,
  path: string,
  depth: number,
  walk: Walk
): DashboardNode | undefined {
  walk.nodes++;
  const found = schemaIssuesOf(raw, NODE_SCHEMA, 'schema', path);
  walk.issues.push(...found);
  if (!isRecord(raw) || typeof raw.component !== 'string' || !raw.component) return undefined;
  const fails = (key: string) => found.some((f) => within(f.path, `${path}/${key}`));
  const usable = Object.fromEntries(Object.entries(raw).filter(([key]) => !fails(key)));
  const { children, ...own } = usable as unknown as DashboardNode;
  if (own.id !== undefined) {
    if (walk.ids.has(own.id)) walk.issues.push(issue('duplicate-id', path, { detail: own.id }));
    walk.ids.add(own.id);
  }
  walk.issues.push(...bindingIssues(own, path, walk), ...contractIssues(own, path, walk));
  if (own.visible !== undefined) {
    walk.issues.push(...visibleIssues(own.visible, `${path}/visible`, walk));
  }
  if (!children || depth >= MAX_DASHBOARD_DEPTH || walk.nodes >= MAX_DASHBOARD_NODES) {
    if (children?.length) walk.issues.push(issue('too-large', `${path}/children`));
    return own;
  }
  const kept = children.flatMap((child, i) => {
    if (walk.nodes >= MAX_DASHBOARD_NODES) return [];
    return cleanNode(child, `${path}/children/${i}`, depth + 1, walk) ?? [];
  });
  if (walk.nodes >= MAX_DASHBOARD_NODES) walk.issues.push(issue('too-large', `${path}/children`));
  return { ...own, children: kept };
}

/** The state's schemas that can be used; a default outside its own schema is left out */
function cleanState(raw: unknown, issues: ManifestIssue[]): Record<string, JsonSchema> {
  if (!isRecord(raw)) return {};
  return Object.fromEntries(
    Object.entries(raw).flatMap(([key, value]) => {
      const path = `/state/${key}`;
      if (!isRecord(value) && typeof value !== 'boolean') return [];
      const schema = value as JsonSchema;
      if (!schemaIsUsable(schema)) {
        issues.push(issue('schema-ref', path));
        return [];
      }
      const unsafe = unsafePatterns(schema);
      if (unsafe.length > 0) {
        issues.push(issue('schema-pattern', path, { detail: unsafe[0]?.problem }));
        return [];
      }
      if (isRecord(schema) && schema.default !== undefined) {
        const wrong = schemaIssuesOf(schema.default, schema, 'state-default', `${path}/default`);
        if (wrong.length > 0) {
          issues.push(...wrong);
          const { default: _default, ...rest } = schema;
          return [[key, rest as JsonSchema] as const];
        }
      }
      return [[key, schema] as const];
    })
  );
}

/** Reads a dashboard as published or written in a page: checked, with only what can be used */
export function loadDashboard(raw: unknown, options: DashboardOptions = {}): LoadedDashboard {
  if (!isRecord(raw)) return fatal('format', '');
  if (raw.format !== MANIFEST_FORMAT) return fatal('format', '/format');
  if (typeof raw.id !== 'string' || !raw.id) return fatal('format', '/id');
  // Either fields or a root (#458)
  if (raw.fields !== undefined) return fatal('format', '/fields');
  if (raw.root === undefined && raw.extends === undefined) return fatal('format', '/root');
  const issues = schemaIssuesOf(raw, DASHBOARD_SCHEMA, 'schema', '');
  const state = cleanState(raw.state, issues);
  const { root: _root, state: _state, ...rest } = raw;
  const partial = raw.extends !== undefined;
  const walk: Walk = { state, options, issues, ids: new Set(), nodes: 0 };
  const root = raw.root === undefined ? undefined : cleanNode(raw.root, '/root', 0, walk);
  if (!root && !partial) return { issues: [...issues, ...fatal('format', '/root').issues] };
  // A part's state may be its parent's: names are checked once merged (`mergeDashboards`)
  const own = partial ? issues.filter((found) => found.code !== 'unknown-state') : issues;
  const dashboard = {
    ...rest,
    version: String(raw.version ?? ''),
    state,
    ...(root ? { root } : {}),
  };
  return { dashboard: dashboard as unknown as Dashboard, issues: own };
}

/** Parses JSON text (a NIP-78 event's content, an editor's) and loads it */
export function loadDashboardJson(json: string, options?: DashboardOptions): LoadedDashboard {
  if (json.length > MAX_DASHBOARD_TEXT) return fatal('too-large', '');
  try {
    return loadDashboard(JSON.parse(json), options);
  } catch {
    return fatal('format', '');
  }
}

/**
 * A dashboard on top of those it `extends`, later ones over earlier: state by key, metadata by
 * key, the root as a whole. Checked again as one.
 */
export function mergeDashboards(
  child: Dashboard,
  parents: readonly Dashboard[],
  options?: DashboardOptions
): LoadedDashboard {
  const { extends: _extends, ...own } = child;
  const layers = [...parents, own];
  const root = layers.reduce<DashboardNode | undefined>((last, d) => d.root ?? last, undefined);
  return loadDashboard(
    {
      ...own,
      state: Object.assign({}, ...layers.map((d) => d.state)),
      metadata: Object.assign({}, ...layers.map((d) => d.metadata)),
      ...(root ? { root } : {}),
    },
    options
  );
}
