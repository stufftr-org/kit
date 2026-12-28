/**
 * @stufftr/plugin-wiki-entity - The options of <str-entity>'s dropdown (a `<str-search-list>`):
 * pages filled in in other fields of the same type, published with this post (#668), then pages
 * found on the relays, and what to do with a name that isn't among them.
 */

import { dTagOf } from '@stufftr/core/nostr/tags';
import type { SearchListItem } from '@stufftr/ui/web/search-list';
import { html, nothing, type TemplateResult } from 'lit';
import {
  createTarget,
  type EntityTypeAffixes,
  entitySnippet,
  entityTypeDTag,
  type WikiEntityData,
} from './core';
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

/**
 * Below the results: "+ Create", also when some entities matched (they may not be the one the user
 * wants), and the name without a page. If the name's d-tag is taken, it offers to create another entity
 * with that name; the composer then asks for a distinct slug.
 */
export function createOptions(
  query: string,
  results: EntitySearchResult[],
  affixes: EntityTypeAffixes,
  m: WikiEntityMessages,
  on: { onCreate: () => void; onNameOnly?: () => void }
): TemplateResult {
  const { dTag, exists } = createTarget(
    query,
    results.map((r) => dTagOf(r.event) ?? ''),
    affixes
  );
  // The d-tag it will produce, when the type adds a prefix or suffix
  const hint = exists
    ? m.distinctSlug
    : affixes.prefix || affixes.suffix
      ? entityTypeDTag(query, affixes)
      : '';
  return html`
    ${results.length === 0 ? html`<div class="status-row">${m.noResults(query)}</div>` : nothing}
    ${exists ? html`<div class="status-row">${m.alreadyExists(dTag)}</div>` : nothing}
    <button class="create-btn" type="button" @click=${on.onCreate}>
      ${exists ? m.createAnother(query) : m.create(query)}
      ${hint ? html`<span class="create-dtag">${hint}</span>` : nothing}
    </button>
    ${
      on.onNameOnly
        ? html`<button class="create-btn name-btn" type="button" @click=${on.onNameOnly}>
            ${m.withoutPage(query)}
          </button>`
        : nothing
    }
  `;
}
