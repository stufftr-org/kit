/**
 * @stufftr/manifest/manifestRules - A manifest's `rules` over a post's values (#651)
 *
 * Each rule is a JSON Logic check (`rules`) over the form's values by field id and the
 * manifest's `constants`; publishing waits while one is false. A field's own `rules` count too,
 * also in a manifest written in code (the loader collects them into `rules`, marked with
 * `field`), and their errors are shown at that field.
 */

import { evaluateRule, truthy } from './rules';
import type { FormData, ManifestRule, NostrPostManifest, ValidationError } from './types';

/** The manifest's rules and its fields' own, each field's marked with `field`, once */
export function manifestRules(manifest: NostrPostManifest): ManifestRule[] {
  const top = manifest.rules ?? [];
  const known = new Set(top.map((rule) => `${rule.field ?? ''}\u0000${rule.id}`));
  const own = manifest.fields.flatMap((field) =>
    (field.rules ?? [])
      .filter((rule) => !known.has(`${field.id}\u0000${rule.id}`))
      .map((rule) => ({ ...rule, field: field.id }))
  );
  return [...top, ...own];
}

/**
 * The rules a post's values don't meet, as validation errors: at the rule's field (else
 * `field` is empty), with its `metadata.message`. A rule that can't be evaluated (an operator
 * outside the subset) fails too: the post isn't checked as the manifest means.
 */
export function ruleErrors(manifest: NostrPostManifest, formData: FormData): ValidationError[] {
  const data = { ...formData, constants: manifest.constants ?? {} };
  return manifestRules(manifest).flatMap((rule): ValidationError[] => {
    const result = evaluateRule(rule.check, data);
    if (result.success && truthy(result.data)) return [];
    return [
      {
        field: rule.field ?? '',
        message: rule.metadata?.message ?? `Rule "${rule.id}" isn't met`,
        code: result.success ? 'RULE' : 'RULE_INVALID',
      },
    ];
  });
}
