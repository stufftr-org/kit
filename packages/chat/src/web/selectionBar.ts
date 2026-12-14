/** Multi-message selection bar and helpers for `<str-chat>` (#549) */

import { css, html } from 'lit';
import { nameOf } from '../people';
import type { TimelineEntry } from '../timeline';
import type { ChatMessages } from './chatMessages';

export const selectionStyles = css`
  .selection-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--str-space-2);
    padding: var(--str-space-2) var(--str-space-3);
    border-top: 1px solid var(--str-color-outline-variant);
    background: var(--str-color-surface-container);
  }
  .selection-count {
    flex: 1;
    font-weight: 600;
    font-size: var(--str-text-sm);
  }
  .select-box {
    flex: none;
    align-self: center;
    accent-color: var(--str-color-primary);
    cursor: pointer;
  }
  .person-trigger {
    display: flex;
    flex: 1;
    min-width: 0;
    align-items: center;
    gap: var(--str-space-3);
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }
  .author-trigger {
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }
`;

export function toggleSelected(selected: ReadonlySet<string>, id: string): Set<string> {
  const next = new Set(selected);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

/** Joins the text of selected messages in timeline order for clipboard copy */
export function joinSelectedText(
  entries: ReadonlyMap<string, TimelineEntry>,
  selected: ReadonlySet<string>,
  nicknames?: Readonly<Record<string, string>>
): string {
  const picked = [...entries.values()].filter(
    (entry) => selected.has(entry.message.id) && !entry.deleted && entry.text
  );
  if (picked.length <= 1) return picked[0]?.text ?? '';
  return picked
    .map((entry) => `${nameOf(entry.message.pubkey, nicknames)}: ${entry.text}`)
    .join('\n');
}

export interface SelectionBarContext {
  count: number;
  messages: ChatMessages;
  on: {
    copy: () => void;
    forward: () => void;
    deleteForMe: () => void;
    cancel: () => void;
  };
}

export const selectionBar = ({ count, messages: m, on }: SelectionBarContext) => html`<div
  class="selection-bar"
  role="toolbar"
  aria-label=${m.selectedCount(count)}
>
  <span class="selection-count">${m.selectedCount(count)}</span>
  <button
    type="button"
    class="str-button str-tonal str-small"
    part="button"
    ?disabled=${count === 0}
    @click=${on.copy}
  >
    ${m.copySelected}
  </button>
  <button
    type="button"
    class="str-button str-tonal str-small"
    part="button"
    ?disabled=${count === 0}
    @click=${on.forward}
  >
    ${m.forward}
  </button>
  <button
    type="button"
    class="str-button str-danger str-small"
    part="button"
    ?disabled=${count === 0}
    @click=${on.deleteForMe}
  >
    ${m.deleteForMe}
  </button>
  <button
    type="button"
    class="str-button str-text str-small"
    part="button"
    @click=${on.cancel}
  >
    ${m.cancel}
  </button>
</div>`;
