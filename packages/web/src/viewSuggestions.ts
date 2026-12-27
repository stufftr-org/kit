/**
 * @stufftr/web - Suggested changes in `StrPost`'s card
 *
 * Update comments of people who aren't the event's editors (`suggestedUpdates`): listed under
 * the event with who suggested what. Each viewer can show the event with a suggestion applied,
 * only for themselves and only on this page; nothing is published.
 */

import { isAiDraft } from '@stufftr/core/nostr/aiDraft';
import type { DisplayableEvent } from '@stufftr/core/nostr/event';
import { fieldUpdates, truncatePubkey } from '@stufftr/posts';
import { html, nothing, type TemplateResult } from 'lit';
import { fieldName, type UpdateContext } from './viewUpdates';

export interface SuggestionMessages {
  /** The list's summary, e.g. "2 suggested changes" */
  suggestions: (count: number) => string;
  /** Applies a suggestion for the viewer */
  showWith: string;
  /** Beside a suggestion an AI wrote parts of (ADR-0029) */
  aiDraft: string;
  /** Takes it back */
  showWithout: string;
}

export const DEFAULT_SUGGESTION_MESSAGES: SuggestionMessages = {
  suggestions: (n) => (n === 1 ? '1 suggested change' : `${n} suggested changes`),
  showWith: 'Show with this change',
  aiDraft: 'Drafted with AI, checked by the author',
  showWithout: 'Show without it',
};

export interface SuggestionsOptions {
  /** Ids of the suggestions shown applied */
  accepted: ReadonlySet<string>;
  onToggle: (id: string) => void;
  messages: SuggestionMessages;
  /** The post they are for */
  context?: UpdateContext;
}

export const renderSuggestions = (
  all: DisplayableEvent[],
  { accepted, onToggle, messages: m, context = {} }: SuggestionsOptions
): TemplateResult | typeof nothing => {
  const { event, manifest, names } = context;
  // One the post has overtaken changes nothing
  const suggestions = all
    .map((suggestion) => ({
      suggestion,
      updates: fieldUpdates(suggestion, event, manifest, names),
    }))
    .filter(({ updates }) => updates.length > 0);
  if (suggestions.length === 0) return nothing;
  return html`
    <details class="view-updates view-suggestions">
      <summary class="view-updates-summary">${m.suggestions(suggestions.length)}</summary>
      <ul class="view-updates-list">
        ${suggestions.map(({ suggestion, updates }) => {
          const id = suggestion.id;
          const isAccepted = id !== undefined && accepted.has(id);
          return html`<li>
            <span class="view-suggestion-author" title=${suggestion.pubkey}
              >${truncatePubkey(suggestion.pubkey)}</span
            >:
            ${updates.map(
              (u) =>
                html`<span class="view-suggestion-line"><strong>${fieldName(manifest, u.fieldId)}</strong>: ${u.rawValue}</span>`
            )}
            ${isAiDraft(suggestion) ? html`<span class="str-hint">${m.aiDraft}</span>` : nothing}
            ${
              id
                ? html`<button
                    type="button"
                    class="view-suggestion-toggle str-chip"
                    part="chip"
                    aria-pressed=${isAccepted ? 'true' : 'false'}
                    @click=${() => onToggle(id)}
                  >
                    ${isAccepted ? m.showWithout : m.showWith}
                  </button>`
                : nothing
            }
          </li>`;
        })}
      </ul>
    </details>
  `;
};
