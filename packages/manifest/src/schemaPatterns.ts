/**
 * @stufftr/manifest/schemaPatterns - `pattern` regexes of a field's schema, checked before they
 * run (#651)
 *
 * A field's schema may come from a relay, and JavaScript can't stop a regex once it runs: a
 * pattern like `^(a+)+$` takes exponential time on `"aaaa…b"`, about 30 characters freeze the
 * tab. The validator also compiles patterns without catching errors, so one that doesn't compile
 * with the `u` flag (`[`, or an escape like `\:`) would throw at submit. So `pattern` and the keys
 * of `patternProperties` are refused when they are longer than `MAX_PATTERN_LENGTH`, don't
 * compile, or repeat a group that repeats inside (`(a+)+`, `(a*)*`, `(a{1,})*`, `((a)+)+`). It's a
 * heuristic: it stops the common forms of catastrophic backtracking, not every slow regex.
 */

import { escapePointer } from '@stufftr/core/helpers/json';

export const MAX_PATTERN_LENGTH = 512;

export type PatternProblem = 'too-long' | 'invalid' | 'nested-quantifier';

export interface UnsafePattern {
  /** Where in the schema, as a JSON pointer (`/properties/code/pattern`) */
  path: string;
  problem: PatternProblem;
}

interface Quantifier {
  length: number;
  /** Matches a varying number of times: `*`, `+`, `{n,}`, `{n,m}` */
  variable: boolean;
  /** Can match more than once */
  repeats: boolean;
}

const QUANTIFIER = /^(?:[*+?]|\{(\d+)(,(\d*))?\})\??/;

function quantifierAt(pattern: string, at: number): Quantifier | undefined {
  const match = QUANTIFIER.exec(pattern.slice(at));
  if (!match) return undefined;
  const length = match[0].length;
  const sign = match[0][0];
  if (sign === '*' || sign === '+') return { length, variable: true, repeats: true };
  if (sign === '?') return { length, variable: false, repeats: false };
  const min = Number(match[1]);
  if (match[2] === undefined) return { length, variable: false, repeats: min > 1 };
  if (match[3] === '') return { length, variable: true, repeats: true };
  const max = Number(match[3]);
  return { length, variable: max > min, repeats: max > 1 };
}

/** The index after a character class that starts at `at` (`[…]`) */
function classEnd(pattern: string, at: number): number {
  let i = at + 1;
  while (i < pattern.length && pattern[i] !== ']') i += pattern[i] === '\\' ? 2 : 1;
  return i + 1;
}

/** The length of a group's prefix after `(`: `?:`, `?=`, `?!`, `?<=`, `?<!`, `?<name>` */
function groupPrefix(pattern: string, at: number): number {
  if (pattern[at] !== '?') return 0;
  const next = pattern[at + 1];
  if (next !== '<') return 2;
  const after = pattern[at + 2];
  if (after === '=' || after === '!') return 3;
  const close = pattern.indexOf('>', at);
  return close === -1 ? 2 : close - at + 1;
}

/** Per open group: whether something in it repeats a varying number of times */
type Groups = boolean[];

const markVariable = (groups: Groups) => {
  groups[groups.length - 1] = true;
};

/** Reads a group's end at `at`: the index after it, or -1 when the group repeats and so does its inside */
function closeGroup(pattern: string, at: number, groups: Groups): number {
  const inner = groups.length > 1 ? groups.pop() === true : false;
  const quantifier = quantifierAt(pattern, at + 1);
  if (inner && quantifier?.repeats) return -1;
  if (inner || quantifier?.variable) markVariable(groups);
  return at + 1 + (quantifier?.length ?? 0);
}

/** Reads what starts at `at`: the index after it, or -1 for a nested quantifier */
function step(pattern: string, at: number, groups: Groups): number {
  const char = pattern[at];
  if (char === '\\') return at + 2;
  if (char === '[') return classEnd(pattern, at);
  if (char === '(') {
    groups.push(false);
    return at + 1 + groupPrefix(pattern, at + 1);
  }
  if (char === ')') return closeGroup(pattern, at, groups);
  const quantifier = quantifierAt(pattern, at);
  if (quantifier?.variable) markVariable(groups);
  return at + (quantifier?.length ?? 1);
}

/** A group that repeats with something inside that repeats a varying number of times */
export function hasNestedQuantifier(pattern: string): boolean {
  const groups: Groups = [false];
  let i = 0;
  while (i < pattern.length) {
    i = step(pattern, i, groups);
    if (i === -1) return true;
  }
  return false;
}

/** What's wrong with a pattern, or undefined when it may run */
export function patternProblem(pattern: string): PatternProblem | undefined {
  if (pattern.length > MAX_PATTERN_LENGTH) return 'too-long';
  try {
    new RegExp(pattern, 'u');
  } catch {
    return 'invalid';
  }
  return hasNestedQuantifier(pattern) ? 'nested-quantifier' : undefined;
}

type Node = Record<string, unknown>;

const isNode = (value: unknown): value is Node =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Keywords whose values are data, not schemas */
const DATA_KEYWORDS = new Set(['const', 'enum', 'default', 'examples']);

/** The patterns of a schema that may not run, wherever they are in it */
export function unsafePatterns(schema: unknown, path = ''): UnsafePattern[] {
  if (Array.isArray(schema))
    return schema.flatMap((item, i) => unsafePatterns(item, `${path}/${i}`));
  if (!isNode(schema)) return [];
  const found: UnsafePattern[] = [];
  const check = (pattern: string, at: string) => {
    const problem = patternProblem(pattern);
    if (problem) found.push({ path: at, problem });
  };
  if (typeof schema.pattern === 'string') check(schema.pattern, `${path}/pattern`);
  if (isNode(schema.patternProperties)) {
    for (const key of Object.keys(schema.patternProperties)) {
      check(key, `${path}/patternProperties/${escapePointer(key)}`);
    }
  }
  for (const [key, value] of Object.entries(schema)) {
    if (DATA_KEYWORDS.has(key) || typeof value !== 'object') continue;
    found.push(...unsafePatterns(value, `${path}/${key}`));
  }
  return found;
}

const checked = new WeakMap<object, boolean>();

/** Whether every pattern of a schema may run (cached per schema object) */
export function patternsAreSafe(schema: unknown): boolean {
  if (!isNode(schema)) return true;
  const known = checked.get(schema);
  if (known !== undefined) return known;
  const safe = unsafePatterns(schema).length === 0;
  checked.set(schema, safe);
  return safe;
}
