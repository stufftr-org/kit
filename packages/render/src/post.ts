/**
 * @stufftr/render - The `rule` check of a post's fields (#694, #695), as json-render's
 * `ValidationFunction`. Publishing a post (`publishPost`, `postValues`, `valuesFromEvents`) is
 * `@stufftr/posts`'s, so publishing needs neither json-render nor Zod.
 */

import type { ValidationFunction } from '@json-render/core';
import { evaluateRule, truthy } from '@stufftr/manifest/rules';
import type { NostrPostManifest } from '@stufftr/manifest/types';

/**
 * The `rule` check of a post's fields (`{ "type": "rule", "args": { "name": "…" } }`): the post's
 * rule of that name holds for its values (`args.values`, which the renderer gives as `/post`).
 * Also when the field is empty: a rule is post-wide, the field only shows it (#694)
 */
export function ruleCheck(
  post: Pick<NostrPostManifest, 'rules' | 'constants'>
): ValidationFunction {
  const rules = new Map((post.rules ?? []).map((rule) => [rule.id, rule]));
  return (_value, args) => {
    const rule = rules.get(String(args?.name));
    if (!rule) return true;
    const values = (args?.values ?? {}) as Record<string, unknown>;
    const result = evaluateRule(rule.check, { ...values, constants: post.constants ?? {} });
    return result.success && truthy(result.data);
  };
}
