/**
 * @stufftr/plugin-wiki-entity - The rows of <wiki-entity-picker>'s dropdown: a page found on the
 * relays, and pages filled in in other fields of the same type, published with this post (#668)
 */

import { html, nothing, type TemplateResult } from 'lit';
import { entitySnippet, type WikiEntityData } from './core';
import type { WikiEntityPickerMessages } from './pickerMessages';
import type { EntitySearchResult } from './search';

/** Picks a row by click, Space or Enter */
const pickable = (onPick: () => void, body: unknown): TemplateResult => html`<div
  role="option"
  class="result-item"
  tabindex="0"
  @click=${onPick}
  @keydown=${(e: KeyboardEvent) => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      onPick();
    }
  }}
>${body}</div>`;

/** A page found on the relays, with its preview button */
export function renderResult(
  { event, versions }: EntitySearchResult,
  m: WikiEntityPickerMessages,
  onSelect: () => void,
  preview: (dTag: string) => unknown
): TemplateResult {
  const dTag = event.tags.find((t) => t[0] === 'd')?.[1] ?? '';
  const title = event.tags.find((t) => t[0] === 'title')?.[1] ?? dTag;
  const snippet = entitySnippet(event.tags, event.content);
  return pickable(
    onSelect,
    html`<div class="result-main">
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
      ${preview(dTag)}`
  );
}

/** Pages filled in in other fields of the type (`plannedEntities`), under their heading */
export const renderPlanned = (
  entities: WikiEntityData[],
  m: WikiEntityPickerMessages,
  onPick: (entity: WikiEntityData) => void
): TemplateResult | typeof nothing =>
  entities.length
    ? html`<div class="status-row">${m.planned}</div>
        ${entities.map((entity) =>
          pickable(
            () => onPick(entity),
            html`<div class="result-main">
              <div class="result-line">
                <span class="result-title">${entity.displayName}</span>
                <span class="result-meta">${m.pageWithPost}</span>
              </div>
            </div>`
          )
        )}`
    : nothing;
