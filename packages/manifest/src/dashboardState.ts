/**
 * @stufftr/manifest/dashboardState - The values a dashboard's components share (#458): where they
 * start, what a component gets for its bound inputs, what an output changes, and which components
 * show. Pure functions; `<str-dashboard>` of `@stufftr/web` holds the state.
 */

import type { JsonSchema } from '@stufftr/core/helpers/jsonSchema';
import { boundKey, type Dashboard, type DashboardNode } from './dashboard';
import { evaluateRule, truthy } from './rules';
import { validateValue } from './schemaValidation';

export type DashboardState = Readonly<Record<string, unknown>>;

/** What visibility rules read besides the state */
export interface DashboardContext {
  /** The viewport in CSS pixels */
  screen: { width: number; height: number };
  /** The signed-in user; no `pubkey` while nobody is */
  user: { pubkey?: string };
}

/** The state at the start: each key's schema `default`; keys without one are unset */
export const startState = (dashboard: Dashboard): DashboardState =>
  Object.fromEntries(
    Object.entries(dashboard.state ?? {}).flatMap(([key, schema]) =>
      typeof schema === 'object' && schema.default !== undefined ? [[key, schema.default]] : []
    )
  );

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** A value with its bindings replaced; undefined where the state has no value */
function resolved(value: unknown, state: DashboardState): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => resolved(item, state)).filter((item) => item !== undefined);
  }
  if (!isRecord(value)) return value;
  if (Object.hasOwn(value, '$bind')) {
    const key = boundKey(value);
    return key !== undefined && Object.hasOwn(state, key) ? state[key] : undefined;
  }
  return Object.fromEntries(
    Object.entries(value).flatMap(([key, item]) => {
      const own = resolved(item, state);
      return own === undefined ? [] : [[key, own]];
    })
  );
}

/** A component's inputs for this state; one bound to a value that isn't set is left out */
export const boundInput = (node: DashboardNode, state: DashboardState): Record<string, unknown> =>
  resolved(node.input ?? {}, state) as Record<string, unknown>;

/** Whether two JSON values are the same */
export function sameValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, i) => sameValue(item, b[i]));
  }
  if (!isRecord(a) || !isRecord(b)) return false;
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) => Object.hasOwn(b, key) && sameValue(a[key], b[key]))
  );
}

const isEmpty = (value: unknown): boolean =>
  value === undefined ||
  value === null ||
  value === '' ||
  (Array.isArray(value) && value.length === 0);

/**
 * The state with a key set to what a component gave out; the same object when nothing changes: an
 * equal value, a key that isn't declared, or a value outside the key's schema. An empty value (a
 * filter cleared: nothing, `''`, `[]`) unsets the key.
 */
export function withValue(
  dashboard: Dashboard,
  state: DashboardState,
  key: string,
  value: unknown
): DashboardState {
  const schemas: Readonly<Record<string, JsonSchema>> = dashboard.state ?? {};
  if (!Object.hasOwn(schemas, key)) return state;
  if (isEmpty(value)) {
    if (!Object.hasOwn(state, key)) return state;
    const { [key]: _unset, ...rest } = state;
    return rest;
  }
  if (Object.hasOwn(state, key) && sameValue(state[key], value)) return state;
  return validateValue(value, schemas[key] ?? true).success ? { ...state, [key]: value } : state;
}

/** Whether a component shows; a rule that can't be evaluated shows it (the loader reports it) */
export function isVisible(
  node: DashboardNode,
  state: DashboardState,
  context: DashboardContext
): boolean {
  if (node.visible === undefined) return true;
  const result = evaluateRule(node.visible, { state, ...context });
  return !result.success || truthy(result.data);
}

/** Changes of the state that follow each other without a pause */
export interface Propagation {
  count: number;
  /** When the last one was (ms) */
  at: number;
}

/** More changes than this in one go are a loop of components changing each other */
export const MAX_PROPAGATION = 100;
/** A pause this long (ms) ends a run of changes */
const PAUSE_MS = 50;

/**
 * Counts a change of the state: components that answer each other's outputs with new values (A sets
 * 1, B sets 2, …) would go on for ever. Undefined when the run is over the limit: the change is
 * dropped.
 */
export function propagated(run: Propagation | undefined, now: number): Propagation | undefined {
  const count = run && now - run.at < PAUSE_MS ? run.count + 1 : 1;
  return count > MAX_PROPAGATION ? undefined : { count, at: now };
}
