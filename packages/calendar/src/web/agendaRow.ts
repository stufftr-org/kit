/**
 * A compact agenda row: time, title, place and topics of one event on one day (`agendaItem`).
 * The title opens the event: in place (its full view, with comments and actions) or, with an
 * `eventHref`, on the app's event page.
 */

import { html, nothing, type TemplateResult } from 'lit';
import type { AgendaItem } from '../agendaItem';
import type { AgendaMessages } from './agendaMessages';

export interface AgendaRowOptions {
  open: boolean;
  /** The app's page of an event, e.g. `#/event/<naddr>`; without it the title opens in place */
  eventHref?: (address: string) => string;
  onToggle: () => void;
  /** The reader's own draft: marked */
  isDraft?: boolean;
  messages: AgendaMessages;
  /** Before the time, e.g. a tickbox; and after the title, e.g. a status */
  lead?: unknown;
  badge?: unknown;
}

/** What a list of its own adds to an event's row, and shows when it is opened */
export interface AgendaRowParts extends Pick<AgendaRowOptions, 'lead' | 'badge'> {
  opened?: unknown;
}

/** When an event is on the day it is listed: its time, all day, or going on since before */
export const agendaWhen = (item: AgendaItem, m: AgendaMessages): string =>
  item.allDay ? m.allDay : item.continued ? m.continued : (item.time ?? '');

export const renderAgendaRow = (item: AgendaItem, options: AgendaRowOptions): TemplateResult => {
  const { messages: m } = options;
  const when = agendaWhen(item, m);
  const title = options.eventHref
    ? html`<a class="agenda-title" href=${options.eventHref(item.address)}>${item.title}</a>`
    : html`<button
        type="button"
        class="agenda-title"
        aria-expanded=${options.open ? 'true' : 'false'}
        @click=${options.onToggle}
      >
        ${item.title}
      </button>`;
  return html`
    <div class="agenda-row ${options.open ? 'open' : ''} ${options.lead ? 'led' : ''}">
      ${options.lead ?? nothing}
      <span class="agenda-time">${when}</span>
      <span class="agenda-main">
        ${options.isDraft ? html`<span><span class="str-badge str-primary">${m.draft}</span></span>` : nothing}
        ${title}
        ${item.place ? html`<span class="agenda-place">${item.place}</span>` : nothing}
        ${
          // Under the place, not a row of their own at the left edge (#691, on a phone)
          item.topics.length > 0
            ? html`<span class="agenda-topics">${item.topics.map((t) => html`<span>#${t}</span>`)}</span>`
            : nothing
        }
      </span>
      ${options.badge ?? nothing}
      ${
        options.eventHref
          ? html`<button type="button" class="agenda-more" aria-expanded=${options.open ? 'true' : 'false'} @click=${options.onToggle}>
              ${options.open ? m.close : m.details}
            </button>`
          : nothing
      }
    </div>
  `;
};
