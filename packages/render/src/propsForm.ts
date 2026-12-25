/**
 * @stufftr/render - An element's props as a post type (#697): its catalog contract made into
 * fields of a generated `StrPost`, so a composer edits props with the same field plugins posts
 * use (contracts → fields → `StrPost`), not with a form engine of its own. A string prop is a
 * `StrText`, a number a `StrNumber`, an enum a `StrSelect` (`{ value, label }` options, from `enum`
 * or `oneOf` of `{ const, title }`; a list of them for an array of an enum), a list of text a
 * `StrTextarea` (one item per line), a boolean a `StrCheckbox`, an object with properties a `StrGroup`,
 * an array of such objects a repeating `StrGroup`.
 *
 * What has no field (a value bound to state, a schema without a plain type) is left to the
 * composer's JSON control at the top level (`json`), and is a `StrText` holding JSON inside a
 * group. Element ids are generated (`p1`, `p2`, …); `nodes` maps them back to prop names.
 */

import { isObject } from '@stufftr/core/helpers/json';
import type { Result } from '@stufftr/core/helpers/result';
import { isEmptyValue } from '@stufftr/core/helpers/values';
import type { Spec, SpecElement } from '@stufftr/manifest/envelope';
import { fieldList, POST_TYPE } from '@stufftr/manifest/envelopeFields';
import type { NostrPostManifest } from '@stufftr/manifest/types';

type Schema = Record<string, unknown>;

/** How one prop (or a group's column) is edited */
export type PropNodeKind =
  | 'text'
  | 'number'
  | 'select'
  | 'choices'
  | 'checkbox'
  | 'lines'
  | 'group'
  | 'rows'
  | 'json';

export interface PropNode {
  /** Its element's id in the form */
  id: string;
  /** The prop's (or the column's) name */
  name: string;
  kind: PropNodeKind;
  /** A group's columns */
  columns?: PropNode[];
  /**
   * A yes/no prop that is on unless set (`default: true`): unticked, it is written `false`, since
   * leaving it out would turn it back on (#705)
   */
  onByDefault?: true;
}

export interface PropsForm {
  spec: Spec;
  /** The post type the renderer draws it with (its fields, a group's with its columns) */
  post: NostrPostManifest;
  /** The post's starting state (`/post/<id>`) */
  values: Record<string, unknown>;
  /** The props it edits, in order */
  nodes: PropNode[];
  /** Props edited as JSON outside the form */
  json: string[];
}

/** The id of the form's post element */
export const PROPS_FORM_ROOT = 'props';

/** A choice of a select: its value and what the user reads */
type Choice = { value: string; label: string };

/**
 * A string enum's choices: `enum`, or `oneOf` of `{ const, title? }` (JSON Schema's way to name
 * each value, e.g. a field's label for its id)
 */
function enumChoices(schema: Schema): Choice[] | undefined {
  if (Array.isArray(schema.enum) && schema.enum.length > 0) {
    return schema.enum.every((v) => typeof v === 'string')
      ? schema.enum.map((value: string) => ({ value, label: value }))
      : undefined;
  }
  if (!Array.isArray(schema.oneOf) || schema.oneOf.length === 0) return undefined;
  const choices = schema.oneOf.map((option: unknown) =>
    isObject(option) && typeof option.const === 'string'
      ? {
          value: option.const,
          label: typeof option.title === 'string' ? option.title : option.const,
        }
      : undefined
  );
  return choices.every((choice) => choice !== undefined) ? (choices as Choice[]) : undefined;
}

/** A schema's one plain type (`["string", "null"]` is a string) */
function plainType(schema: Schema): string | undefined {
  const types = [schema.type]
    .flat()
    .filter((t): t is string => typeof t === 'string' && t !== 'null');
  return types.length === 1 ? types[0] : undefined;
}

const objectProperties = (schema: Schema): Record<string, Schema> | undefined =>
  isObject(schema.properties) && Object.keys(schema.properties).length > 0
    ? (schema.properties as Record<string, Schema>)
    : undefined;

/** How a value of this schema is edited (`json`: no field fits) */
function kindOf(schema: Schema): PropNodeKind {
  if (enumChoices(schema)) return 'select';
  const type = plainType(schema);
  if (type === 'string') return 'text';
  if (type === 'number' || type === 'integer') return 'number';
  if (type === 'boolean') return 'checkbox';
  if (type === 'object' && objectProperties(schema)) return 'group';
  if (type !== 'array' || !isObject(schema.items)) return 'json';
  const items = schema.items as Schema;
  if (enumChoices(items)) return 'choices';
  if (plainType(items) === 'string') return 'lines';
  return plainType(items) === 'object' && objectProperties(items) ? 'rows' : 'json';
}

/** A value its field can't hold (a `$state` binding, a number in a text) goes to JSON */
function fits(kind: PropNodeKind, value: unknown): boolean {
  if (value === undefined || value === null) return true;
  switch (kind) {
    case 'text':
    case 'select':
      return typeof value === 'string';
    case 'number':
      return typeof value === 'number';
    case 'checkbox':
      return typeof value === 'boolean';
    case 'choices':
    case 'lines':
      return Array.isArray(value) && value.every((v) => typeof v === 'string');
    case 'group':
      return isObject(value) && !Object.keys(value).some((key) => key.startsWith('$'));
    case 'rows':
      return Array.isArray(value) && value.every(isObject);
    default:
      return true;
  }
}

/** The field type and element type of each kind */
const FIELDS: Record<PropNodeKind, { type: string; element: string }> = {
  text: { type: 'string', element: 'StrText' },
  json: { type: 'string', element: 'StrText' },
  number: { type: 'number', element: 'StrNumber' },
  checkbox: { type: 'boolean', element: 'StrCheckbox' },
  // A list of text, one item per line
  lines: { type: 'string', element: 'StrTextarea' },
  select: { type: 'enum', element: 'StrSelect' },
  choices: { type: 'enum[]', element: 'StrSelect' },
  group: { type: 'object', element: 'StrGroup' },
  rows: { type: 'object[]', element: 'StrGroup' },
};

/** The schema of one row of a group (`rows`: its items), or of a select's values */
const inner = (schema: Schema, kind: PropNodeKind): Schema =>
  kind === 'rows' || kind === 'choices' ? (schema.items as Schema) : schema;

interface Builder {
  elements: Record<string, SpecElement>;
  next: number;
  /** Labels by top-level prop, from an editor's messages (translations) */
  labels: Readonly<Record<string, string>>;
}

/** The node and its element (and its columns') for one prop */
function build(b: Builder, name: string, schema: Schema, kind: PropNodeKind, top = true): PropNode {
  b.next += 1;
  // The editor's label, else the contract's `title`, else the key (UI finding 5 on #691)
  const label =
    (top ? b.labels[name] : undefined) ?? (typeof schema.title === 'string' ? schema.title : name);
  const id = `p${b.next}`;
  const description =
    typeof schema.description === 'string' ? { description: schema.description } : {};
  const own = inner(schema, kind);
  const columnsOf = kind === 'group' || kind === 'rows' ? objectProperties(own) : undefined;
  const columns = Object.entries(columnsOf ?? {}).map(([column, sub]) =>
    build(b, column, sub, kindOf(sub), false)
  );
  const choices = kind === 'select' || kind === 'choices' ? enumChoices(own) : undefined;
  b.elements[id] = {
    type: FIELDS[kind].element,
    props: {
      label,
      // The prop's key after the label, as the raw controls show it (Q39 on #691)
      hint: name,
      type: FIELDS[kind].type,
      ...description,
      ...(choices ? { options: choices } : {}),
    },
    children: columns.map((column) => column.id),
  };
  return {
    id,
    name,
    kind,
    ...(columns.length > 0 ? { columns } : {}),
    ...(kind === 'checkbox' && schema.default === true ? { onByDefault: true as const } : {}),
  };
}

/** A prop's value as its field holds it */
function toField(node: PropNode, value: unknown): unknown {
  if (value === undefined || value === null) return null;
  if (node.kind === 'json') return JSON.stringify(value);
  if (node.kind === 'lines') return (value as string[]).join('\n');
  const row = (given: unknown) =>
    Object.fromEntries(
      (node.columns ?? []).map((column) => [
        column.id,
        toField(column, (given as Record<string, unknown>)[column.name]),
      ])
    );
  if (node.kind === 'group') return row(value);
  if (node.kind === 'rows') return (value as unknown[]).map(row);
  return value;
}

/** The form of an element's props, from its contract's `properties` */
export function propsForm(
  properties: Readonly<Record<string, unknown>>,
  props: Readonly<Record<string, unknown>> = {},
  labels: Readonly<Record<string, string>> = {},
  /** `jsonFields`: a prop with no field of its own is a text field holding JSON, not left out */
  options: { jsonFields?: boolean } = {}
): PropsForm {
  const b: Builder = { elements: {}, next: 0, labels };
  const nodes: PropNode[] = [];
  const json: string[] = [];
  const names = [...new Set([...Object.keys(properties), ...Object.keys(props)])];
  for (const name of names) {
    const schema = isObject(properties[name]) ? (properties[name] as Schema) : {};
    const kind = kindOf(schema);
    const own = kind === 'json' || !fits(kind, props[name]) ? 'json' : kind;
    if (own === 'json' && !options.jsonFields) json.push(name);
    else nodes.push(build(b, name, schema, own));
  }
  const spec: Spec = {
    root: PROPS_FORM_ROOT,
    elements: {
      [PROPS_FORM_ROOT]: { type: POST_TYPE, props: {}, children: nodes.map((node) => node.id) },
      ...b.elements,
    },
  };
  const post = {
    id: 'props-form',
    version: '1.0.0',
    fields: fieldList(spec).map((placed) => placed.field),
  } as NostrPostManifest;
  return { spec, post, values: fieldValues({ nodes }, props), nodes, json };
}

/** The form's state (`/post`) for these props: each prop as its field holds it */
export const fieldValues = (
  form: Pick<PropsForm, 'nodes'>,
  props: Readonly<Record<string, unknown>>
): Record<string, unknown> =>
  Object.fromEntries(form.nodes.map((node) => [node.id, toField(node, props[node.name])]));

/** A column's text that isn't JSON */
export interface PropProblem {
  name: string;
  text: string;
  problem: string;
}

/** A JSON field's value, parsed; a problem when it doesn't parse */
function parsedField(node: PropNode, value: unknown, problems: PropProblem[]): unknown {
  try {
    return JSON.parse(String(value)) as unknown;
  } catch (error) {
    problems.push({
      name: node.name,
      text: String(value),
      problem: error instanceof Error ? error.message : '',
    });
    return undefined;
  }
}

/** A field's value as the prop's (`undefined`: unset) */
function fromField(node: PropNode, value: unknown, problems: PropProblem[]): unknown {
  if (node.kind === 'checkbox') {
    if (value === true) return true;
    return node.onByDefault ? false : undefined;
  }
  if (isEmptyValue(value)) return undefined;
  if (node.kind === 'json') return parsedField(node, value, problems);
  const row = (given: unknown) => {
    const entries = (node.columns ?? []).flatMap((column) => {
      const v = fromField(column, (given as Record<string, unknown> | null)?.[column.id], problems);
      return v === undefined ? [] : [[column.name, v] as const];
    });
    return Object.fromEntries(entries);
  };
  if (node.kind === 'group') {
    const result = row(value);
    return Object.keys(result).length > 0 ? result : undefined;
  }
  if (node.kind === 'rows') return (value as unknown[]).map(row);
  if (node.kind === 'lines') {
    const items = String(value)
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    return items.length > 0 ? items : undefined;
  }
  return value;
}

/**
 * The props the form's state holds (`/post`), each by name (`undefined`: removed), or the
 * columns whose JSON doesn't parse
 */
export function formProps(
  form: Pick<PropsForm, 'nodes'>,
  post: Readonly<Record<string, unknown>>
): Result<Record<string, unknown>, PropProblem[]> {
  const { props, problems } = formPropsAsFar(form, post);
  return problems.length > 0 ? { success: false, error: problems } : { success: true, data: props };
}

/** The props as far as they read: a column's text that isn't JSON left out, and listed */
export function formPropsAsFar(
  form: Pick<PropsForm, 'nodes'>,
  post: Readonly<Record<string, unknown>>
): { props: Record<string, unknown>; problems: PropProblem[] } {
  const problems: PropProblem[] = [];
  const props = Object.fromEntries(
    form.nodes.map((node) => [node.name, fromField(node, post[node.id], problems)])
  );
  return { props, problems };
}
