/**
 * @stufftr/manifest/ruleWarnings - Likely mistakes in a manifest's rules (#651)
 *
 * Rules are standard JSON Logic: `<`, `<=`, `>`, `>=` and the equality operators compare what
 * they're given. An object-valued field (`date`, `geo`, `ref`, `profile`, `object`) compared as a
 * whole gives a meaningless result (two dates compare as `"[object Object]"`), and so does a list
 * (`string[]`), so the loader warns (`rule-object`): compare a part of it by its path instead
 * (`{ "var": "when.start" }`, `{ "var": "tags.0" }`).
 */

import type { ManifestRule, NostrPostManifest } from './types';
import { isListType } from './valueSchema';

const COMPARISONS = new Set(['==', '===', '!=', '!==', '<', '<=', '>', '>=']);
const OBJECT_TYPES = new Set(['date', 'geo', 'ref', 'profile', 'object']);

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The path a `{ "var": … }` reads, if the value is one */
function varPath(value: unknown): unknown {
  if (!isObject(value) || Object.keys(value).length !== 1 || !('var' in value)) return undefined;
  const arg = value.var;
  return Array.isArray(arg) ? arg[0] : arg;
}

/** The paths a rule compares as a whole, anywhere in it */
function comparedPaths(rule: unknown): string[] {
  if (Array.isArray(rule)) return rule.flatMap(comparedPaths);
  if (!isObject(rule)) return [];
  return Object.entries(rule).flatMap(([operator, raw]) => {
    const args = Array.isArray(raw) ? raw : [raw];
    const own = COMPARISONS.has(operator)
      ? args.map(varPath).filter((path): path is string => typeof path === 'string')
      : [];
    return [...own, ...args.flatMap(comparedPaths)];
  });
}

/** A warning for each object-valued field a rule compares without a path into it */
export function ruleObjectIssues(manifest: NostrPostManifest) {
  const objectFields = new Set(
    manifest.fields
      .filter((f) => OBJECT_TYPES.has(String(f.type)) || isListType(f.type))
      .map((f) => f.id)
  );
  if (objectFields.size === 0) return [];
  const check = (rules: readonly ManifestRule[] | undefined, path: string) =>
    (rules ?? []).flatMap((rule, i) =>
      [...new Set(comparedPaths(rule.check))]
        .filter((compared) => objectFields.has(compared))
        .map((compared) => ({
          severity: 'warning' as const,
          code: 'rule-object',
          path: `${path}/${i}/check`,
          detail: compared,
        }))
    );
  return [
    ...check(
      manifest.rules?.filter((rule) => rule.field === undefined),
      '/rules'
    ),
    ...manifest.fields.flatMap((field, i) => check(field.rules, `/fields/${i}/rules`)),
  ];
}
