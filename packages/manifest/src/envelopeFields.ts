/**
 * @stufftr/manifest/envelopeFields - A post's fields from its spec (#694): the one field list
 * headless code reads (publishing, AI fill, views, the coordinator), whatever renders the body.
 *
 * - The envelope's `fields` entries are spread into the props of the element with the same id
 *   (`spreadFields`); a contract both there and inline is an issue.
 * - A field is an element with a contract prop (`type`, `schema`, `required`, `mapTo`,
 *   `mapBehavior`, `attachTo`). Its plugin is its type without `Str` (`StrStars` → `stars`).
 * - A field's own fields (a group's rows) are its children with a contract.
 */

import type { JsonSchema } from '@stufftr/core/helpers/jsonSchema';
import { CONTRACT_KEYS, type Envelope, type Spec, type SpecElement } from './envelope';
import type { FieldInput, FieldType, ManifestRule, NostrTarget, PostField } from './types';

/** The element type of a post scope */
export const POST_TYPE = 'StrPost';

export interface FieldIssue {
  severity: 'event' | 'warning';
  /**
   * `contract-twice` (inline and in `fields`), `contract-inline` (inline with more than one
   * body), `field-unused` (a `fields` entry with no element of its id)
   */
  code: 'contract-twice' | 'contract-inline' | 'field-unused';
  path: string;
  detail?: string;
}

const contractKeys = new Set<string>(CONTRACT_KEYS);
const TEXT_KEYS = ['label', 'placeholder', 'description', 'hint'] as const;
/** Props a field element takes that aren't its plugin's input */
const OWN_KEYS = new Set<string>([...CONTRACT_KEYS, ...TEXT_KEYS, 'checks', 'value']);

/** Whether an element's props hold a field's contract */
export const isFieldElement = (
  element: { props?: Readonly<Record<string, unknown>> } | undefined
): boolean => Object.keys(element?.props ?? {}).some((key) => contractKeys.has(key));

/** A field plugin's id from an element type (`StrStars` → `stars`, `StrListView` → `list-view`) */
export const pluginId = (type: string): string =>
  type
    .replace(/^Str/, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .toLowerCase();

const elementPath = (body: number, id: string) => `/body/${body}/spec/elements/${id}`;

function inlineIssues(envelope: Envelope): FieldIssue[] {
  if (envelope.body.length < 2) return [];
  return envelope.body.flatMap((entry, b) =>
    Object.entries(entry.spec.elements)
      .filter(([, element]) => isFieldElement(element))
      .map(([id]) => ({
        severity: 'event' as const,
        code: 'contract-inline' as const,
        path: `${elementPath(b, id)}/props`,
        detail: id,
      }))
  );
}

/**
 * The bodies with the envelope's `fields` spread into their elements' props, and the issues:
 * contracts written twice, inline with several bodies, entries with no element
 */
export function spreadFields(envelope: Envelope): { envelope: Envelope; issues: FieldIssue[] } {
  const issues: FieldIssue[] = inlineIssues(envelope);
  const fields = envelope.fields ?? [];
  const body = envelope.body.map((entry, b) => {
    const elements = { ...entry.spec.elements };
    const hasPost = Object.values(elements).some((element) => element.type === POST_TYPE);
    fields.forEach(({ id, ...contract }, i) => {
      const element = elements[id];
      if (!element) {
        if (hasPost)
          issues.push({
            severity: 'event',
            code: 'field-unused',
            path: `/fields/${i}`,
            detail: id,
          });
        return;
      }
      for (const key of Object.keys(contract).filter((k) => k in (element.props ?? {}))) {
        issues.push({
          severity: 'event',
          code: 'contract-twice',
          path: `${elementPath(b, id)}/props/${key}`,
          detail: id,
        });
      }
      elements[id] = { ...element, props: { ...contract, ...element.props } };
    });
    return { ...entry, spec: { ...entry.spec, elements } };
  });
  return { envelope: { ...envelope, body }, issues };
}

/** What places elements: an element's `children` and `slots` */
export interface Placing {
  type?: string;
  children?: readonly string[];
  slots?: Readonly<Record<string, readonly string[]>>;
}

/** The ids an element places: its children, then its slots' */
export const placedIds = (element: Placing | undefined): string[] => [
  ...(element?.children ?? []),
  ...Object.values(element?.slots ?? {}).flat(),
];

/**
 * `id` and every element under it (children and slots), depth first, each once; an id without an
 * element is listed with nothing under it. `enter` says whether to go below an element (`depth`:
 * 0 for `id`, 1 for what it places, …); default always
 */
export function subtree<E extends Placing>(
  spec: { readonly elements: Readonly<Record<string, E | undefined>> },
  id: string,
  enter: (element: E, id: string, depth: number) => boolean = () => true
): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const stack: [string, number][] = [[id, 0]];
  for (let next = stack.pop(); next; next = stack.pop()) {
    const [at, depth] = next;
    if (seen.has(at)) continue;
    seen.add(at);
    out.push(at);
    const element = spec.elements[at];
    if (!element || !enter(element, at, depth)) continue;
    const below = placedIds(element);
    for (let i = below.length - 1; i >= 0; i--) stack.push([below[i] as string, depth + 1]);
  }
  return out;
}

const asString = (value: unknown): string | undefined =>
  typeof value === 'string' ? value : undefined;

/** The names of the rules a field's `checks` name (`{ "type": "rule", "args": { "name": … } }`) */
export function checkRuleNames(props: Readonly<Record<string, unknown>>): string[] {
  const checks = Array.isArray(props.checks) ? props.checks : [];
  return checks.flatMap((check) => {
    const { type, args } = (check ?? {}) as { type?: unknown; args?: { name?: unknown } };
    const name = type === 'rule' ? asString(args?.name) : undefined;
    return name ? [name] : [];
  });
}

/**
 * The field's `type` when written; `enum` for `options` without a schema; a field with its own
 * fields holds rows (`object[]` for an array schema, else `object`). Otherwise the loader takes
 * it from the schema
 */
function writtenType(
  props: Readonly<Record<string, unknown>>,
  fields?: readonly PostField[]
): string | undefined {
  if (typeof props.type === 'string') return props.type;
  // `options` without a schema: their values are the field's (format 2's short form `enum`)
  if (!fields && props.schema === undefined && Array.isArray(props.options)) return 'enum';
  if (!fields) return undefined;
  return (props.schema as { type?: unknown } | undefined)?.type === 'array' ? 'object[]' : 'object';
}

/**
 * One field element as a `PostField` (with `type` only when written: the loader fills it in from
 * the schema); its own fields (a group's) in `fields`, whose `mapTo` may be left out
 */
export function postField(
  id: string,
  element: SpecElement,
  fields?: PostField[],
  inner = false
): PostField {
  const props = element.props ?? {};
  const schema = props.schema as JsonSchema | undefined;
  const own = Object.fromEntries(Object.entries(props).filter(([key]) => !OWN_KEYS.has(key)));
  const metadata = Object.fromEntries(
    TEXT_KEYS.flatMap((key) => (typeof props[key] === 'string' ? [[key, props[key]]] : []))
  );
  const input: FieldInput = {
    ...own,
    ...(schema === undefined ? {} : { value: { schema } }),
    ...(fields ? { fields } : {}),
  };
  const type = writtenType(props, fields);
  const mapTo = Array.isArray(props.mapTo) ? (props.mapTo as NostrTarget[]) : undefined;
  return {
    id,
    ...(type ? { type: type as FieldType } : {}),
    uiPlugin: pluginId(element.type),
    ...(Object.keys(input).length > 0 ? { input } : {}),
    ...(mapTo || !inner ? { mapTo: mapTo ?? [] } : {}),
    ...(props.mapBehavior === 'first-active' || props.mapBehavior === 'all-active'
      ? { mapBehavior: props.mapBehavior }
      : {}),
    ...(props.required === true ? { required: true } : {}),
    ...(Object.keys(metadata).length > 0 ? { metadata } : {}),
    ...(typeof props.attachTo === 'string' ? { attachTo: props.attachTo } : {}),
  } as PostField;
}

/** Where a field is in the spec, for issues */
export interface PlacedField {
  field: PostField;
  /** Its element's id (the field's id) and its pointer in the envelope */
  path: string;
}

/**
 * The fields under an element, in order: field elements, and their own fields inside them.
 * Another post's fields aren't this post's
 */
function fieldsUnder(
  spec: Spec,
  id: string,
  seen: Set<string>,
  base: string,
  inner = false
): PlacedField[] {
  const element = spec.elements[id];
  if (!element || seen.has(id)) return [];
  seen.add(id);
  const own = inner || isFieldElement(element);
  const below = placedIds(element).flatMap((child) =>
    spec.elements[child]?.type === POST_TYPE ? [] : fieldsUnder(spec, child, seen, base, own)
  );
  if (!isFieldElement(element)) return below;
  const fields = below.map((placed) => placed.field);
  const field = postField(id, element, fields.length > 0 ? fields : undefined, inner);
  // The group draws its rows, not the renderer: it reads their `visible` here (#907)
  const shown = inner && element.visible !== undefined ? { visible: element.visible } : {};
  return [{ field: { ...field, ...shown }, path: `${base}/${id}` }];
}

/**
 * A post's fields: those under the post element `postId` (default: the spec's root), not inside
 * another post. `base` is the elements' pointer (`/body/0/spec/elements`)
 */
export function fieldList(spec: Spec, postId: string = spec.root, base = ''): PlacedField[] {
  const post = spec.elements[postId];
  if (!post) return [];
  const seen = new Set([postId]);
  return placedIds(post).flatMap((id) =>
    spec.elements[id]?.type === POST_TYPE ? [] : fieldsUnder(spec, id, seen, base)
  );
}

/**
 * The envelope's rules as a post's (`ManifestRule`), each once and post-wide: checked before
 * publishing whatever fields name it (#694). A rule is often an invariant across fields
 * ("a low rating needs text"), so it runs also when the field that shows it is empty; a field's
 * `checks` only say where the renderer shows it.
 */
export function postRules(envelope: Envelope): ManifestRule[] {
  return (envelope.rules ?? []).map((rule) => ({
    id: rule.id,
    check: rule.check,
    ...(rule.message ? { metadata: { message: rule.message } } : {}),
  }));
}
