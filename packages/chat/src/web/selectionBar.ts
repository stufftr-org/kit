/** Multi-message selection toolbar template for `<str-chat>` (#549) */

import { html } from 'lit';
import type { ChatMessages } from '../chatMessages';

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
