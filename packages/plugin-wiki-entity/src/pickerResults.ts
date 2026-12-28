/**
 * @stufftr/plugin-wiki-entity - The options of <str-entity>'s dropdown (a `<str-search-list>`):
 * pages filled in in other fields of the same type, published with this post (#668), then pages
 * found on the relays.
 */

import { dTagOf } from '@stufftr/core/nostr/tags';
import type { SearchListItem } from '@stufftr/ui/web/search-list';
import { html, nothing, type TemplateResult } from 'lit';
import { entitySnippet, type WikiEntityData } from './core';
import type { WikiEntityMessages } from './pickerMessages';
import type { EntitySearchResult } from './search';

/** A page found on the relays, with its preview button */
export function resultOption(
  { event, versions }: EntitySearchResult,
  m: WikiEntityMessages,
  preview: (dTag: string) => unknown
): SearchListItem {
  const dTag = dTagOf(event) ?? '';
  const title = event.tags.find((t) => t[0] === 'title')?.[1] ?? dTag;
  const snippet = entitySnippet(event.tags, event.content);
  return {
    id: `page:${event.id || dTag}`,
    label: title,
    content: html`<div class="result-main">
        <div class="result-line">
          <span class="result-title">${title}</span>
          <span class="result-meta">
            ${new Date(event.created_at * 1000).toLocaleDateString()} · ${m.versions(versions)}
          </span>
        </div>
        <div class="result-line">
          <span class="result-slug">${dTag}</span>
          ${snippet ? html`<span class="result-snippet">${snippet}</span>` : nothing}
        </div>
      </div>
      ${preview(dTag)}`,
  };
}

/** A page filled in in another field of the type (`plannedEntities`) */
export const plannedOption = (
  entity: WikiEntityData,
  index: number,
  m: WikiEntityMessages
): SearchListItem => ({
  id: `planned:${index}:${entity.displayName ?? ''}`,
  label: entity.displayName ?? '',
  content: html`<div class="result-main">
    <div class="result-line">
      <span class="result-title">${entity.displayName}</span>
      <span class="result-meta">${m.pageWithPost}</span>
    </div>
  </div>`,
});

/** The heading of the planned pages, above the options */
export const plannedHeading = (
  entities: WikiEntityData[],
  m: WikiEntityMessages
): TemplateResult | typeof nothing =>
  entities.length ? html`<div class="status-row">${m.planned}</div>` : nothing;
