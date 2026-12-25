/** Banner at the top of a conversation showing the user's pinned message(s) (#552) */

import { html, nothing } from 'lit';
import type { ChatMessages } from '../chatMessages';
import { previewText } from '../people';
import type { TimelineEntry } from '../timeline';

export interface PinnedBarContext {
  pinnedIds: readonly string[];
  entries: ReadonlyMap<string, TimelineEntry>;
  index: number;
  messages: ChatMessages;
  on: {
    jump: (id: string) => void;
    next: () => void;
    unpin: (id: string) => void;
  };
}

export const pinnedBar = ({ pinnedIds, entries, index, messages: m, on }: PinnedBarContext) => {
  const pinned = pinnedIds
    .map((id) => entries.get(id))
    .filter((entry): entry is TimelineEntry => !!entry && !entry.deleted);
  if (pinned.length === 0) return nothing;
  const activeIndex = ((index % pinned.length) + pinned.length) % pinned.length;
  const current = pinned[pinned.length - 1 - activeIndex];
  if (!current) return nothing;
  const label = pinned.length > 1 ? m.pinnedCount(activeIndex + 1, pinned.length) : m.pinnedMessage;
  const preview = previewText(current.text) || m.file;
  return html`<div class="pinned-bar" part="header">
    <button
      type="button"
      class="pinned-jump"
      @click=${() => {
        on.jump(current.message.id);
        if (pinned.length > 1) on.next();
      }}
    >
      <span class="pinned-label">📌 ${label}</span>
      <span class="pinned-text">${preview}</span>
    </button>
    <button
      type="button"
      class="str-icon-button"
      aria-label=${m.unpinMessage}
      title=${m.unpinMessage}
      @click=${() => on.unpin(current.message.id)}
    >
      ✕
    </button>
  </div>`;
};
