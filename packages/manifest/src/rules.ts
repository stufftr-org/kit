/**
 * @stufftr/manifest/rules - Rules in JSON Logic, a small subset (#557 item 16, #651)
 *
 * Rules are JSON (`{ "<=": [{ "var": "min" }, { "var": "max" }] }`), evaluated without running
 * code: no `new Function`, so a strict CSP is fine. Only these operators exist; any other is an
 * error, so nothing needs blocking:
 *
 * - reading values: `var`
 * - comparisons: `==`, `===`, `!=`, `!==`, `<`, `<=`, `>`, `>=` (`<` and `<=` also "between" with 3)
 * - arithmetic: `+`, `-`, `*`, `/`, `%`, `min`, `max`
 * - logic: `and`, `or`, `if` (`?:`), `!`, `!!`
 *
 * It is real JSON Logic (jsonlogic.com): the same rules give the same results in any JSON Logic
 * library, and it passes JSON Logic's shared tests for these operators (`rules.test.ts`).
 */

import type { Result } from '@stufftr/core/helpers/result';

/** A rule: JSON, where an object with one key is an operation (`{ "+": [1, 2] }`) */
export type Rule = unknown;

export interface RuleError {
  /** `unknown-operator`: an operator outside the subset */
  code: 'unknown-operator';
  /** The operator */
  operator: string;
}

type Operation = (args: readonly Rule[], data: unknown) => unknown;

/** JSON Logic's truthiness: `0`, `""`, `[]`, `null`, `false` and missing values are false */
export const truthy = (value: unknown): boolean =>
  Array.isArray(value) ? value.length > 0 : Boolean(value);

const isOperation = (rule: Rule): rule is Record<string, unknown> =>
  typeof rule === 'object' &&
  rule !== null &&
  !Array.isArray(rule) &&
  Object.keys(rule).length === 1;

/** A value at a dotted path (`venue.name`, `items.0`); `""` is the whole data */
function valueAt(data: unknown, path: unknown, fallback: unknown): unknown {
  if (path === '' || path === null || path === undefined) return data;
  let value: unknown = data;
  for (const key of String(path).split('.')) {
    // Own keys only: `constructor` or `toString` aren't values
    if (value === null || value === undefined || !Object.hasOwn(Object(value), key))
      return fallback;
    value = (value as Record<string, unknown>)[key];
    if (value === undefined) return fallback;
  }
  return value;
}

const number = (value: unknown): number => Number.parseFloat(String(value));

// JSON Logic's comparisons are JavaScript's, coercion included
const compare = {
  // biome-ignore lint/suspicious/noDoubleEquals: JSON Logic's == is JavaScript's loose equality
  loose: (a: unknown, b: unknown): boolean => a == b,
  less: (a: unknown, b: unknown): boolean => (a as number) < (b as number),
  lessOrEqual: (a: unknown, b: unknown): boolean => (a as number) <= (b as number),
};

/** Operators that evaluate their arguments themselves (in order, stopping early) */
const lazy: Record<string, Operation> = {
  and: (args, data) => {
    let value: unknown;
    for (const arg of args) {
      value = evaluate(arg, data);
      if (!truthy(value)) return value;
    }
    return value;
  },
  or: (args, data) => {
    let value: unknown;
    for (const arg of args) {
      value = evaluate(arg, data);
      if (truthy(value)) return value;
    }
    return value;
  },
  if: (args, data) => {
    let i = 0;
    for (; i + 1 < args.length; i += 2) {
      if (truthy(evaluate(args[i], data))) return evaluate(args[i + 1], data);
    }
    return i < args.length ? evaluate(args[i], data) : null;
  },
};
lazy['?:'] = lazy.if as Operation;

/** Operators on their evaluated arguments */
const eager: Record<string, (values: unknown[], data: unknown) => unknown> = {
  var: ([path, fallback = null], data) => valueAt(data, path, fallback),
  '==': ([a, b]) => compare.loose(a, b),
  '===': ([a, b]) => a === b,
  '!=': ([a, b]) => !compare.loose(a, b),
  '!==': ([a, b]) => a !== b,
  '<': ([a, b, c]) =>
    c === undefined ? compare.less(a, b) : compare.less(a, b) && compare.less(b, c),
  '<=': ([a, b, c]) =>
    c === undefined
      ? compare.lessOrEqual(a, b)
      : compare.lessOrEqual(a, b) && compare.lessOrEqual(b, c),
  '>': ([a, b]) => compare.less(b, a),
  '>=': ([a, b]) => compare.lessOrEqual(b, a),
  '+': (values) => values.reduce<number>((sum, v) => sum + number(v), 0),
  '*': (values) => values.reduce<number>((product, v) => product * number(v), 1),
  '-': ([a, b]) => (b === undefined ? -number(a) : number(a) - number(b)),
  '/': ([a, b]) => number(a) / number(b),
  '%': ([a, b]) => number(a) % number(b),
  min: (values) => Math.min(...values.map(number)),
  max: (values) => Math.max(...values.map(number)),
  '!': ([a]) => !truthy(a),
  '!!': ([a]) => truthy(a),
};

/** The operators rules may use */
export const RULE_OPERATORS: readonly string[] = [...Object.keys(lazy), ...Object.keys(eager)];

function evaluate(rule: Rule, data: unknown): unknown {
  if (Array.isArray(rule)) return rule.map((item) => evaluate(item, data));
  if (!isOperation(rule)) return rule;
  const [operator, raw] = Object.entries(rule)[0] as [string, unknown];
  const args = Array.isArray(raw) ? raw : [raw];
  const ownLazy = Object.hasOwn(lazy, operator) ? lazy[operator] : undefined;
  if (ownLazy) return ownLazy(args, data);
  const ownEager = Object.hasOwn(eager, operator) ? eager[operator] : undefined;
  // checkRule ran first: every operator is known
  if (!ownEager) return null;
  return ownEager(
    args.map((arg) => evaluate(arg, data)),
    data
  );
}

/**
 * Evaluates a rule over data (`var` reads it). Fails, without evaluating, for an operator outside
 * the subset.
 */
export function evaluateRule(rule: Rule, data: unknown = {}): Result<unknown, RuleError> {
  const checked = checkRule(rule);
  if (!checked.success) return checked;
  return { success: true, data: evaluate(rule, data) };
}

/** Whether a rule uses only the subset's operators (for the manifest editor and validation) */
export function checkRule(rule: Rule): Result<void, RuleError> {
  if (Array.isArray(rule)) {
    for (const item of rule) {
      const checked = checkRule(item);
      if (!checked.success) return checked;
    }
    return { success: true, data: undefined };
  }
  if (!isOperation(rule)) return { success: true, data: undefined };
  const [operator, args] = Object.entries(rule)[0] as [string, unknown];
  if (!RULE_OPERATORS.includes(operator)) {
    return { success: false, error: { code: 'unknown-operator', operator } };
  }
  return checkRule(args);
}
