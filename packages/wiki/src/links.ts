import { matchFieldOption } from '@stufftr/manifest/enumOptions';
import { templateText } from '@stufftr/manifest/template';
import type { NostrPostManifest, PostField } from '@stufftr/manifest/types';
import type { ExternalIdLink } from './externalIds';
import type { WikiLinkTemplate, WikiManifest } from './types';

const encode = (value: string): string => encodeURIComponent(value).replace(/%3A/gi, ':');

/** `{fieldId.key}`: a key of the option selected in an enum field, e.g. its `code` */
function optionKeyValue(
  name: string,
  formData: Record<string, unknown>,
  fields: PostField[]
): string | undefined {
  const dot = name.indexOf('.');
  const field = fields.find((f) => f.id === name.slice(0, dot));
  const value = formData[name.slice(0, dot)];
  if (!field || typeof value !== 'string') return undefined;
  return matchFieldOption(field, value)?.[name.slice(dot + 1)] || undefined;
}

/**
 * A placeholder's value: `i:<namespace>` from the `i` tags, `fieldId.key` from
 * the selected enum option, otherwise a field of `formData`
 */
function placeholderValue(
  name: string,
  tags: string[][],
  formData: Record<string, unknown>,
  fields: PostField[]
): string | undefined {
  if (name.startsWith('i:')) {
    const prefix = `${name.slice(2)}:`;
    return tags.find((t) => t[0] === 'i' && t[1]?.startsWith(prefix))?.[1]?.slice(prefix.length);
  }
  if (name.includes('.')) return optionKeyValue(name, formData, fields);
  return templateText(formData[name]) || undefined;
}

/** The link a template gives for an entity, if its condition holds and every placeholder has a value */
export function linkFromTemplate(
  template: WikiLinkTemplate,
  tags: string[][],
  formData: Record<string, unknown>,
  fields: PostField[] = []
): ExternalIdLink | undefined {
  const { when } = template;
  if (when && templateText(formData[when.field]).toLowerCase() !== when.equals.toLowerCase()) {
    return undefined;
  }
  let missing = false;
  const url = template.url.replace(/\{([^}]+)\}/g, (_, name: string) => {
    const value = placeholderValue(name.trim(), tags, formData, fields);
    if (value === undefined) missing = true;
    return encode(value ?? '');
  });
  // Web links only, also when a placeholder makes the start of the link (#651)
  return missing || !/^https?:\/\//i.test(url) ? undefined : { url, provider: template.label };
}

/** Links the manifest's `wikiConfig.links` derive for an entity (its tags and parsed form data) */
export function manifestLinks(
  manifest: NostrPostManifest,
  tags: string[][],
  formData: Record<string, unknown>
): ExternalIdLink[] {
  const templates = (manifest as WikiManifest).wikiConfig?.links ?? [];
  return templates
    .map((template) => linkFromTemplate(template, tags, formData, manifest.fields))
    .filter((link): link is ExternalIdLink => !!link);
}

/** A URL as links are compared: without the scheme, `www.` and a trailing slash, lower case */
export const urlKey = (url: string): string =>
  url
    .trim()
    .replace(/^https?:\/\/(www\.)?/i, '')
    .replace(/\/+$/, '')
    .toLowerCase();

/** The web links a page's fields hold (e.g. its "Listen" players), as `urlKey`s */
export const shownUrls = (data: Record<string, unknown> | undefined): Set<string> =>
  new Set(
    Object.values(data ?? {})
      .flat()
      .filter((v): v is string => typeof v === 'string' && /^https?:\/\/\S+$/.test(v.trim()))
      .map(urlKey)
  );
