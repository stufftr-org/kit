/** A conversation's messages, by day */

import { dayName } from '@stufftr/core/helpers/dayTime';
import { html, nothing } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import { byDay, type TimelineEntry } from '../timeline';
import { messageRow, type RowContext } from './messageRow';

/** Messages of one author within this time show their name once (s) */
const GROUP_SECONDS = 5 * 60;

const isFirst = (entries: readonly TimelineEntry[], i: number): boolean => {
  const [before, message] = [entries[i - 1]?.message, entries[i]?.message];
  return (
    before?.pubkey !== message?.pubkey ||
    (message?.created_at ?? 0) - (before?.created_at ?? 0) > GROUP_SECONDS
  );
};

export const messageList = (context: RowContext) => {
  const m = context.messages;
  const days = byDay([...context.entries.values()]);
  if (days.length === 0) {
    // Read once: older messages are on the devices that received them, unless kept for this one
    const { chat, conversation } = context;
    if (conversation.invitedBy) return nothing; // its messages come once the user joined
    const readOnce = chat.transports.find((t) => t.id === conversation.transport)?.readOnce;
    return html`<div class="str-empty">
      <p>${m.noMessages}</p>
      ${readOnce ? html`<p class="str-hint">${m.olderElsewhere}</p>` : ''}
    </div>`;
  }
  return html`<div class="messages" role="log">
    ${repeat(
      days,
      // By day: when an earlier day arrives, the others' rows (and their files) stay as they are
      ({ day }) => day,
      ({ entries }) => html`<div class="day">
          ${dayName(entries[0]?.message.created_at ?? 0, m)}
        </div>
        ${repeat(
          entries,
          (e) => e.message.id,
          (e, i) => messageRow(e, isFirst(entries, i), context)
        )}`
    )}
  </div>`;
};

/** Scrolls to a message in `element` and marks it for a moment */
export const showMessage = (element: Element, id: string): void => {
  const row = element.shadowRoot?.querySelector(`[data-id="${CSS.escape(id)}"]`);
  row?.scrollIntoView({ block: 'center' });
  row?.classList.add('found');
  setTimeout(() => row?.classList.remove('found'), 2_000);
};
