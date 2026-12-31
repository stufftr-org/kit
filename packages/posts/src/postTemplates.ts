/**
 * A post's `titleTemplate` and `dTagTemplate` (Q20 on #698), filled with its values when it is
 * published: the `title` tag of its events, and the `d` tag of its addressable ones as a NIP-54
 * d-tag (`Bitcoin (Beer)` → `bitcoin-beer`), from the d-tag template, else the title. One with the
 * mode `id` names the thing the post is about, so there is one post per person and thing.
 */

import { fillPlaceholders } from '@stufftr/core/helpers/placeholders';
import { nip54DTag } from '@stufftr/core/helpers/textNormalize';
import { parseAddress } from '@stufftr/core/nostr/address';
import { fillTemplate } from '@stufftr/manifest/templateFill';
import { linksPages, thingOf } from '@stufftr/manifest/things';
import type { EventBundle, NostrPostManifest, PostField } from '@stufftr/manifest/types';
import { baseType, listValue } from '@stufftr/manifest/valueSchema';
import { pluginCells } from '@stufftr/plugins/cells';

/** The title its template gives; undefined without one or when nothing is left */
export function templateTitle(
  post: NostrPostManifest,
  values: Record<string, unknown>
): string | undefined {
  const template = post.titleTemplate;
  return (template && fillTemplate(template, values, post.fields)) || undefined;
}

/**
 * What a value names, by the id that stays: a place's on OpenStreetMap, as everyone may have a page
 * of their own for it, or its point on the map; of others their page's address, or the address in a
 * field that links it (an `a` tag), such as the manifest a review is about (#851)
 */
function idOfValue(value: unknown, field: PostField): string | undefined {
  const [first] = listValue(value);
  if (typeof first === 'string' && linksPages(field) && parseAddress(first)) return first;
  const { page, ids = [] } = thingOf(first, field, pluginCells) ?? {};
  const known = ids.filter(({ tag }) => tag !== 'r').map(({ id }) => id);
  return baseType(field.type) === 'geo' ? (known[0] ?? page) : (page ?? known[0]);
}

/** `place:osm:node:1`: the same thing gives the same d-tag; undefined when one can't be told */
function thingDTag(
  pattern: string,
  values: Record<string, unknown>,
  fields: readonly PostField[]
): string | undefined {
  let isKnown = true;
  const filled = fillPlaceholders(pattern, (name) => {
    const field = fields.find((f) => f.id === name);
    const id = field && idOfValue(values[name], field);
    if (!id) isKnown = false;
    return id ?? '';
  });
  return isKnown ? filled : undefined;
}

/** The d-tag its templates give (the d-tag template's, else the title's) */
export function templateDTag(
  post: NostrPostManifest,
  values: Record<string, unknown>
): string | undefined {
  const template = post.dTagTemplate;
  if (template?.mode === 'id') return thingDTag(template.pattern, values, post.fields);
  const filled = template ? fillTemplate(template, values, post.fields) : '';
  return nip54DTag(filled || (templateTitle(post, values) ?? '')) || undefined;
}

/** The bundle's events with the template's `title` tag, replacing any they had */
export function withTemplateTitle(
  bundle: EventBundle,
  values: Record<string, unknown>,
  given?: string
): EventBundle {
  const title = given || templateTitle(bundle.manifest, values);
  if (!title) return bundle;
  return {
    ...bundle,
    events: bundle.events.map((event) => ({
      ...event,
      tags: [...event.tags.filter((tag) => tag[0] !== 'title'), ['title', title]],
    })),
  };
}
