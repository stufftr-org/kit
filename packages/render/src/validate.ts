/**
 * @stufftr/render - Checking a spec against the catalog (#693): json-render's own checks (the
 * catalog's `validate`, `validateSpec`) and what they let through:
 *
 * - a contract prop bound to state (`mapTo: { "$state": … }`): only props marked `x-bindable`
 *   may be bound;
 * - an event a component doesn't have (json-render accepts any on a component without events);
 * - an action's params (json-render doesn't check them);
 * - `visible` conditions and `checks` types (`specChecks`).
 *
 * Issues are reported, not thrown, with a severity as the loader's (ADR-0019): `event` when the
 * post's events would change (a field's contract), `presentation` otherwise (it is drawn without
 * the element or the prop).
 */

import { type Spec, validateSpec } from '@json-render/core';
import type { JsonSchema } from '@stufftr/core/helpers/jsonSchema';
import { CONTRACT_PROPS, isBindable } from '@stufftr/manifest/fieldProps';
import { z } from 'zod';
import type { BuiltCatalog } from './catalog';
import { fitIssues } from './fitChecks';
import { BUILT_IN_ACTIONS } from './schema';
import { conditionIssues } from './specChecks';

export interface SpecIssue {
  severity: 'event' | 'presentation' | 'warning';
  /**
   * `catalog` (json-render's catalog), `structure` (`validateSpec`'s code in `detail`), `bound`,
   * `event`, `params`, `visible`, `visible-path`, `check-type`, `component-fit` (a warning)
   */
  code: string;
  /** JSON Pointer into the spec, e.g. `/elements/rating/props/mapTo` */
  path: string;
  message: string;
  detail?: string;
}

const EXPRESSION_KEYS = new Set([
  '$state',
  '$bindState',
  '$bindItem',
  '$item',
  '$index',
  '$cond',
  '$computed',
  '$template',
]);

/** Whether a value is or holds a json-render expression */
export const hasExpression = (value: unknown): boolean => {
  if (Array.isArray(value)) return value.some(hasExpression);
  if (value === null || typeof value !== 'object') return false;
  return Object.entries(value).some(
    ([key, inner]) => EXPRESSION_KEYS.has(key) || hasExpression(inner)
  );
};

const pointer = (...segments: Array<string | number>): string =>
  segments.map((s) => `/${String(s).replaceAll('~', '~0').replaceAll('/', '~1')}`).join('');

const contractProps = new Set<string>(CONTRACT_PROPS);
const severityOf = (prop: string | undefined): SpecIssue['severity'] =>
  prop !== undefined && contractProps.has(prop) ? 'event' : 'presentation';

/** json-render's catalog issues, as ours */
function catalogIssues(spec: Spec, built: BuiltCatalog): SpecIssue[] {
  const result = built.catalog.validate(spec);
  if (result.success) return [];
  return (result.error?.issues ?? []).map((issue) => {
    const path = issue.path.map((p) => (typeof p === 'symbol' ? String(p) : p));
    // elements/<id>/props/<prop>/…
    const prop = path[0] === 'elements' && path[2] === 'props' ? String(path[3]) : undefined;
    return {
      severity: severityOf(prop),
      code: 'catalog',
      path: pointer(...path),
      message: issue.message,
    };
  });
}

function structureIssues(spec: Spec): SpecIssue[] {
  const result = validateSpec(spec);
  return result.issues.map((issue) => ({
    severity: 'presentation',
    code: 'structure',
    path: issue.elementKey ? pointer('elements', issue.elementKey) : '',
    message: issue.message,
    detail: issue.code,
  }));
}

const builtIn = new Set(BUILT_IN_ACTIONS.map((action) => action.name));

/** An action binding's params without the values a spec resolves at run time */
const staticParams = (params: unknown): Record<string, unknown> =>
  params !== null && typeof params === 'object'
    ? Object.fromEntries(Object.entries(params).filter(([, value]) => !hasExpression(value)))
    : {};

/** Params with expressions are checked by their other values: drop `required` for them */
const paramsSchema = (schema: JsonSchema, given: unknown): JsonSchema => {
  if (typeof schema !== 'object' || given === null || typeof given !== 'object') return schema;
  const bound = Object.entries(given)
    .filter(([, value]) => hasExpression(value))
    .map(([key]) => key);
  const required = Array.isArray(schema.required)
    ? schema.required.filter((name) => !bound.includes(String(name)))
    : undefined;
  return required ? { ...schema, required } : schema;
};

function elementIssues(
  id: string,
  element: Spec['elements'][string],
  built: BuiltCatalog
): SpecIssue[] {
  const entry = built.entries.get(element.type);
  if (!entry) return [];
  const issues: SpecIssue[] = [];
  for (const [prop, value] of Object.entries(element.props ?? {})) {
    const schema = entry.props.properties[prop];
    if (schema !== undefined && hasExpression(value) && !isBindable(schema)) {
      issues.push({
        severity: severityOf(prop),
        code: 'bound',
        path: pointer('elements', id, 'props', prop),
        message: `"${prop}" of ${element.type} can't be bound to state`,
      });
    }
  }
  for (const [event, bindings] of Object.entries(element.on ?? {})) {
    if (!entry.events.includes(event)) {
      issues.push({
        severity: 'presentation',
        code: 'event',
        path: pointer('elements', id, 'on', event),
        message: `${element.type} has no event "${event}"`,
      });
    }
    [bindings].flat().forEach((binding, index) => {
      const schema = built.actions.get(binding.action);
      if (schema === undefined || builtIn.has(binding.action)) return;
      const result = z
        .fromJSONSchema(paramsSchema(schema, binding.params) as never)
        .safeParse(staticParams(binding.params));
      if (result.success) return;
      issues.push({
        severity: 'presentation',
        code: 'params',
        path: pointer(
          'elements',
          id,
          'on',
          event,
          ...(Array.isArray(bindings) ? [index] : []),
          'params'
        ),
        message: `"${binding.action}": ${result.error.issues.map((i) => i.message).join('; ')}`,
      });
    });
  }
  return issues;
}

/**
 * Every issue of a spec against the catalog; none: it validates. `checks`: the app's own check
 * functions beside json-render's and `rule`
 */
export function specIssues(
  spec: Spec,
  built: BuiltCatalog,
  options: { checks?: readonly string[] } = {}
): SpecIssue[] {
  return [
    ...catalogIssues(spec, built),
    ...structureIssues(spec),
    ...conditionIssues(spec, options.checks),
    ...fitIssues(spec, built),
    ...Object.entries(spec.elements ?? {}).flatMap(([id, element]) =>
      elementIssues(id, element, built)
    ),
  ];
}

/** The element types a spec uses */
export const specTypes = (spec: Spec): string[] => [
  ...new Set(Object.values(spec.elements ?? {}).map((element) => element.type)),
];

/**
 * Loads the stubs of the types a spec uses (their contracts register when they load); a type the
 * app has no component for stays unknown, and validation reports it
 */
export async function loadSpecTypes(spec: Spec, built: BuiltCatalog): Promise<void> {
  await Promise.all(
    specTypes(spec).map((type) =>
      built.stubs
        .get(type)
        ?.load()
        .catch(() => undefined)
    )
  );
}
