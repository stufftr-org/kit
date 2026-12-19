/**
 * @stufftr/render - json-render's `pattern` check runs a regular expression from the spec on what
 * the user types; nothing else checks it when a spec is drawn (Q24 on #698). The runtime renames
 * each `pattern` check to `str-pattern` when a field registers it (json-render's built-ins can't
 * be replaced by name), and `str-pattern` refuses a pattern that is too long, invalid or open to
 * catastrophic backtracking (`patternProblem`), as the loader does for a schema's `pattern`s.
 */

import type { ValidationCheck, ValidationConfig, ValidationFunction } from '@json-render/core';
import { patternProblem } from '@stufftr/manifest/schemaPatterns';

export const SAFE_PATTERN = 'str-pattern';

/** `pattern`, refusing what may not run: such a check never passes */
export const safePattern: ValidationFunction = (value, args) => {
  const pattern = args?.pattern;
  if (typeof value !== 'string' || typeof pattern !== 'string') return false;
  if (patternProblem(pattern)) return false;
  return new RegExp(pattern).test(value);
};

/** A field's checks with each `pattern` check going to `str-pattern` */
export function guardedChecks(config: ValidationConfig): ValidationConfig {
  if (!config.checks?.some((check) => check.type === 'pattern')) return config;
  const checks = config.checks.map(
    (check): ValidationCheck =>
      check.type === 'pattern' ? { ...check, type: SAFE_PATTERN } : check
  );
  return { ...config, checks };
}
