/**
 * @stufftr/manifest/altDefault - The generated `alt` text (NIP-31) of an event whose manifest sets
 * no template (#476)
 *
 * The manifest's name, then the post's title (from `wikiConfig.titleTemplate`, else the first text
 * field), then the other fields in the post's order (its `children`, whatever their `visible`) as
 * `label: value` (#698). Values as `altValue` writes them; the whole line ends at a whole field
 * before 280 characters. A manifest that wants another alt writes an `alt` template.
 */

import { ALT_VALUE_MAX, altValue, cut } from './altValue';
import { isTemplate, type Template, templateFieldIds } from './template';
import { fillTemplate } from './templateFill';
import type { FormData, NostrPostManifest } from './types';

/** Longest generated `alt` */
export const ALT_MAX = 280;

const titleTemplateOf = (manifest: NostrPostManifest): Template | undefined => {
  const config = Reflect.get(manifest, 'wikiConfig');
  const template =
    typeof config === 'object' && config !== null
      ? Reflect.get(config, 'titleTemplate')
      : undefined;
  return isTemplate(template) ? template : undefined;
};

/** The title and the fields it is made of */
function altTitle(manifest: NostrPostManifest, formData: FormData) {
  const template = titleTemplateOf(manifest);
  if (template) {
    return {
      title: cut(fillTemplate(template, formData, manifest.fields), ALT_VALUE_MAX),
      used: templateFieldIds(template.pattern),
    };
  }
  const field = manifest.fields.find(
    (f) => f.type === 'string' && typeof formData[f.id] === 'string' && formData[f.id]
  );
  return field
    ? { title: altValue(field, formData[field.id]), used: [field.id] }
    : { title: '', used: [] };
}

/** The generated `alt` of a post's events; undefined when there is nothing to say */
export function generatedAlt(manifest: NostrPostManifest, formData: FormData): string | undefined {
  const name = manifest.metadata?.name?.trim() ?? '';
  const { title, used } = altTitle(manifest, formData);
  let alt = [name, title].filter(Boolean).join(': ');
  for (const field of manifest.fields) {
    if (used.includes(field.id)) continue;
    const value = altValue(field, formData[field.id]);
    if (!value) continue;
    const part = `${field.metadata?.label ?? field.id}: ${value}`;
    const next = alt ? `${alt}; ${part}` : part;
    if (next.length > ALT_MAX) break;
    alt = next;
  }
  return alt || undefined;
}
