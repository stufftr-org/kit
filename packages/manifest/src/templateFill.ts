/**
 * @stufftr/manifest/templateFill - Filling a template (`{ pattern, mode }`, #698) with a post's
 * values: `raw` writes them as stored (d-tags, links), `text` readably (`altValue`), leaving out a
 * `; `-separated part whose placeholders are all empty ("Summary: {summary}" without a summary).
 * A dotted placeholder (`{style.code}`) is a stored key in either mode.
 */

import { fillPlaceholders } from '@stufftr/core/helpers/placeholders';
import { altValue } from './altValue';
import { interpolateTemplate, storedKey, type Template, templateText } from './template';
import type { PostField } from './types';

const PART = '; ';

/** One placeholder's value in `text` mode */
function textValue(
  name: string,
  formData: Record<string, unknown>,
  fields: readonly PostField[]
): string {
  if (name.includes('.')) return storedKey(name, formData, fields) ?? '';
  const field = fields.find((f) => f.id === name);
  return field ? altValue(field, formData[name]) : templateText(formData[name]);
}

/** A template filled with a post's values; '' when nothing is left */
export function fillTemplate(
  template: Template,
  formData: Record<string, unknown>,
  fields: readonly PostField[] = []
): string {
  if (template.mode === 'raw') return interpolateTemplate(template.pattern, formData, fields);
  const parts = template.pattern.split(PART).flatMap((part) => {
    let named = false;
    let filled = false;
    const text = fillPlaceholders(part, (name) => {
      named = true;
      const value = textValue(name, formData, fields);
      if (value) filled = true;
      return value;
    });
    return named && !filled ? [] : [text];
  });
  return parts
    .join(PART)
    .replace(/\(\s*\)/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}
