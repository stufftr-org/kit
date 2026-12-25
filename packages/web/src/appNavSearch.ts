/** The search of <str-app-nav>: its box, and what the searches beyond the menu found */

import type { MenuResult, MenuSearch } from '@stufftr/plugins/menu';
import { html, nothing, type TemplateResult } from 'lit';
import type { AppNavMessages } from './appNavMessages';

export type Found =
  { status: 'searching' | 'failed' } | { status: 'done'; results: readonly MenuResult[] };

export const searchBox = (label: string, query: string, type: (query: string) => void) =>
  html`<input
    class="str-input grow"
    part="input"
    type="search"
    aria-label=${label}
    placeholder=${label}
    .value=${query}
    @input=${(e: Event) => type((e.target as HTMLInputElement).value)}
  />`;

interface SearchesContext {
  searches: readonly MenuSearch[];
  /** By the search's id, for the query as it is */
  found: ReadonlyMap<string, Found>;
  messages: AppNavMessages;
  run: (search: MenuSearch) => void;
  pick: (search: string, result: MenuResult) => void;
}

const say = (text: string) =>
  html`<p class="str-hint line" part="message" role="status">${text}</p>`;

function results(
  { id, label }: MenuSearch,
  { found: all, messages: m, pick }: SearchesContext
): TemplateResult | typeof nothing {
  const found = all.get(id);
  if (!found) return nothing;
  if (found.status !== 'done') {
    return say(found.status === 'searching' ? m.searching : m.searchFailed(label));
  }
  if (found.results.length === 0) return say(m.nothingFound(label));
  return html`<h3>${label}</h3>
    ${found.results.map(
      (result) => html`<button
        type="button"
        class="str-list-item"
        part="item"
        @click=${() => pick(id, result)}
      >
        <span class="found">
          <span>${result.label}</span>
          ${result.note ? html`<span class="str-hint">${result.note}</span>` : nothing}
        </span>
      </button>`
    )}`;
}

export const searchesPart = (context: SearchesContext): TemplateResult =>
  html`<div class="searches">
      ${context.searches.map(
        (search) => html`<button
          type="button"
          class="str-button str-tonal str-small"
          part="button"
          @click=${() => context.run(search)}
        >
          ${context.messages.searchIn(search.label)}
        </button>`
      )}
    </div>
    ${context.searches.map((search) => results(search, context))}`;
