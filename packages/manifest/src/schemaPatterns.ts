/**
 * @stufftr/manifest/schemaPatterns - `pattern` regexes of a field's schema, checked before they
 * run (#651)
 *
 * A field's schema may come from a relay, and JavaScript can't stop a regex once it runs: a
 * pattern like `^(a+)+$` takes exponential time on `"aaaa…b"`, about 30 characters freeze the
 * tab. The validator also compiles patterns without catching errors, so one that doesn't compile
 * with the `u` flag (`[`, or an escape like `\:`) would throw at submit. So `pattern` and the keys
 * of `patternProperties` are refused when they are longer than `MAX_PATTERN_LENGTH`, don't
 * compile, repeat a group that repeats inside (`(a+)+`, `(a*)*`, `(a{1,})*`, `((a)+)+`) or has
 * alternatives that could match the same input (`(a|a)+`, `(a|ab)+`; `(ab|cd)+` may run, #705), or have three variable repeats in a row (`.*.*.*b`). It's a
 * heuristic: it stops the common forms of catastrophic backtracking, not every slow regex.
 */

import { escapePointer, isObject } from '@stufftr/core/helpers/json';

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
  /** Can match no times (`?`, `*`, `{0,…}`): what follows may start the alternative instead */
  optional: boolean;
}

const QUANTIFIER = /^(?:[*+?]|\{(\d+)(,(\d*))?\})\??/;

function quantifierAt(pattern: string, at: number): Quantifier | undefined {
  const match = QUANTIFIER.exec(pattern.slice(at));
  if (!match) return undefined;
  const length = match[0].length;
  const sign = match[0][0];
  if (sign === '*') return { length, variable: true, repeats: true, optional: true };
  if (sign === '+') return { length, variable: true, repeats: true, optional: false };
  // Once or not at all varies like {0,1} (#705 review: (a?a?a)+ backtracks exponentially)
  if (sign === '?') return { length, variable: true, repeats: false, optional: true };
  const min = Number(match[1]);
  const optional = min === 0;
  if (match[2] === undefined) return { length, variable: false, repeats: min > 1, optional };
  if (match[3] === '') return { length, variable: true, repeats: true, optional };
  const max = Number(match[3]);
  return { length, variable: max > min, repeats: max > 1, optional };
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

/** Per open group: what it holds so far */
interface Group {
  /** Something in it repeats a varying number of times */
  variable: boolean;
  /** It has alternatives (`a|b`) */
  alternatives: boolean;
  /**
   * Each alternative's first character when it's a plain one (`ab|cd`: a, c), else null (a
   * class, `.`, a group, an empty alternative): distinct plain ones can match only one way
   */
  firsts: (string | null)[];
  /** The next atom starts an alternative */
  starting: boolean;
  /**
   * Atoms repeated a varying number of times one after another that can match the same
   * characters, so far (`.*.*` is 2; `\\d+\\s*` is 1: digits aren't spaces)
   */
  run: number;
  /** What the run's last atom matches (`chars`) */
  last: string;
}

const newGroup = (): Group => ({
  variable: false,
  alternatives: false,
  firsts: [],
  starting: true,
  run: 0,
  last: '',
});

/**
 * What an atom matches, roughly: `any` (`.`, a class, a group, a negated escape), `d`, `w`, `s`
 * (`\\d`, `\\w`, `\\s`), else the plain character
 */
function charsAt(pattern: string, at: number): string {
  const char = pattern[at] ?? '';
  if (char === '.' || char === '[' || char === '(' || char === ')') return 'any';
  if (char !== '\\') return char;
  const next = pattern[at + 1] ?? '';
  if (next === 'd' || next === 'w' || next === 's') return next;
  return /[A-Za-z]/.test(next) ? 'any' : next;
}

const IN_CLASS: Record<string, RegExp> = { d: /\d/, w: /\w/, s: /\s/ };

/** Whether two atoms (`charsAt`) can match the same character */
function overlap(a: string, b: string): boolean {
  if (a === 'any' || b === 'any' || a === b) return true;
  const classA = IN_CLASS[a];
  const classB = IN_CLASS[b];
  if (classA && classB) return (a === 'd' && b === 'w') || (a === 'w' && b === 'd');
  if (classA) return classA.test(b);
  if (classB) return classB.test(a);
  return false;
}

/** An alternative starts with `first` (null: not a plain character) */
function starts(group: Group, first: string | null): void {
  if (!group.starting) return;
  group.firsts.push(first);
  group.starting = false;
}

/** Its alternatives could match the same input: not all start with distinct plain characters */
function ambiguous(group: Group): boolean {
  if (!group.alternatives) return false;
  if (group.starting) group.firsts.push(null);
  return group.firsts.includes(null) || new Set(group.firsts).size < group.firsts.length;
}

/** The plain character an atom at `at` matches, else null (`\\d`, `.`, a class) */
function plainAt(pattern: string, at: number): string | null {
  const char = pattern[at] ?? '';
  if (char === '\\') {
    const next = pattern[at + 1] ?? '';
    return /[A-Za-z0-9]/.test(next) ? null : next;
  }
  return char === '.' || char === '[' ? null : char;
}

/** Three variable repeats in a row that overlap (`.*.*.*`) can split the input in O(n³) ways */
export const MAX_VARIABLE_RUN = 3;

/**
 * An atom (matching `chars`) ended in the innermost group: -1 when it makes too long a run of
 * variable repeats that can match the same characters
 */
function atom(groups: Group[], variable: boolean, chars = 'any'): number {
  const group = groups[groups.length - 1] as Group;
  if (!variable) {
    group.run = 0;
    return 0;
  }
  group.variable = true;
  group.run = group.run > 0 && overlap(group.last, chars) ? group.run + 1 : 1;
  group.last = chars;
  return group.run >= MAX_VARIABLE_RUN ? -1 : 0;
}

/**
 * Reads a group's end at `at`: the index after it, or -1 when the group repeats and what's in it
 * can match in more than one way (it repeats inside, or has alternatives: `(a|a)+`)
 */
function closeGroup(pattern: string, at: number, groups: Group[]): number {
  const inner = groups.length > 1 ? (groups.pop() as Group) : newGroup();
  const quantifier = quantifierAt(pattern, at + 1);
  if ((inner.variable || ambiguous(inner)) && quantifier?.repeats) return -1;
  if (atom(groups, inner.variable || quantifier?.variable === true) === -1) return -1;
  return at + 1 + (quantifier?.length ?? 0);
}

/** Reads what starts at `at`: the index after it, or -1 for a pattern that may not run */
function step(pattern: string, at: number, groups: Group[]): number {
  const char = pattern[at];
  if (char === '(') {
    starts(groups[groups.length - 1] as Group, null);
    groups.push(newGroup());
    return at + 1 + groupPrefix(pattern, at + 1);
  }
  if (char === ')') return closeGroup(pattern, at, groups);
  if (char === '|') {
    const group = groups[groups.length - 1] as Group;
    if (group.starting) group.firsts.push(null);
    group.alternatives = true;
    group.starting = true;
    group.run = 0;
    return at + 1;
  }
  if (char === '^' || char === '$') {
    atom(groups, false);
    return at + 1;
  }
  const end = char === '\\' ? at + 2 : char === '[' ? classEnd(pattern, at) : at + 1;
  const quantifier = quantifierAt(pattern, end);
  // An optional first atom doesn't decide how the alternative starts (`a?b|b`)
  starts(groups[groups.length - 1] as Group, quantifier?.optional ? null : plainAt(pattern, at));
  if (atom(groups, quantifier?.variable === true, charsAt(pattern, at)) === -1) return -1;
  return end + (quantifier?.length ?? 0);
}

/**
 * A group that repeats with something inside that can match in more than one way (it repeats a
 * varying number of times, `(a+)+`, or has alternatives, `(a|a)+`), or `MAX_VARIABLE_RUN` variable
 * repeats in a row (`.*.*.*b`)
 */
export function hasNestedQuantifier(pattern: string): boolean {
  const groups: Group[] = [newGroup()];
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

const isNode = (value: unknown): value is Node => isObject(value);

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
