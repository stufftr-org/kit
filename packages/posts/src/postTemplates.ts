/**
 * A post's `titleTemplate` and `dTagTemplate` (Q20 on #698), filled with its values when it is
 * published: the `title` tag of its events, and the `d` tag of its addressable ones as a NIP-54
 * d-tag (`Bitcoin (Beer)` → `bitcoin-beer`), from the d-tag template, else the title.
 */

import { nip54DTag } from '@stufftr/core/helpers/textNormalize';
import { fillTemplate } from '@stufftr/manifest/templateFill';
import type { EventBundle, NostrPostManifest } from '@stufftr/manifest/types';

/** The title its template gives; undefined without one or when nothing is left */
export function templateTitle(
  post: NostrPostManifest,
  values: Record<string, unknown>
): string | undefined {
  const template = post.titleTemplate;
  return (template && fillTemplate(template, values, post.fields)) || undefined;
}

/** The d-tag its templates give (the d-tag template's, else the title's) */
export function templateDTag(
  post: NostrPostManifest,
  values: Record<string, unknown>
): string | undefined {
  const template = post.dTagTemplate;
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
