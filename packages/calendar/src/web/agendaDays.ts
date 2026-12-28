/**
 * @stufftr/calendar - <str-calendar-days>
 *
 * The events of <str-calendar-agenda> under day headings (and, in month view, the month's grid
 * above them). It is the agenda's layout of <str-post-feed>: the feed loads the events and
 * their comments and reactions, this element groups them by day (`groupEventsByDay`) as compact
 * rows. One event at a time opens in full under its row (the feed's thread rendering: comments,
 * actions, venue map), so a month of hundreds of events stays light. With `rowParts` it lists events
 * that aren't a feed's, e.g. a file's (`<str-calendar-import>`): `threads` needs only their `root`,
 * no `ctx`, and what an opened row shows is the caller's.
 */

import type { SignedEvent } from '@stufftr/signer';
import { StrElement } from '@stufftr/ui/web';
import {
  baseStyles,
  draftOf,
  type FeedThread,
  type FeedThreadContext,
  feedStyle,
  renderFeedThread,
} from '@stufftr/web';
import type { PreviewSize } from '@stufftr/web/post-previews';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { type AgendaWindow, eventTimeZone, formatAgendaDate, groupEventsByDay } from '../agenda';
import { agendaItem } from '../agendaItem';
import { type AgendaMessages, DEFAULT_AGENDA_MESSAGES } from './agendaMessages';
import { type AgendaRowParts, agendaWhen, renderAgendaRow } from './agendaRow';
import { agendaStyles } from './agendaStyles';
import { renderMonthGrid } from './monthGrid';

@customElement('str-calendar-days')
export class NostrCalendarDays extends StrElement {
  static override styles = [baseStyles, feedStyle, agendaStyles];

  @property({ attribute: false }) threads: readonly Pick<FeedThread, 'root'>[] = [];
  @property({ attribute: false }) ctx?: FeedThreadContext;
  /** The window the threads were loaded for */
  @property({ attribute: false }) window?: AgendaWindow;
  @property({ type: Boolean }) month = false;
  /** The next window is loading: these days stay, dimmed */
  @property({ type: Boolean }) loading = false;
  @property({ attribute: false }) messages: AgendaMessages = DEFAULT_AGENDA_MESSAGES;
  /** The app's page of an event (`<str-calendar-agenda>`'s `eventHref`) */
  @property({ attribute: false }) eventHref?: (address: string) => string;

  /** What each event's row has besides, `first` on the first day it is listed */
  @property({ attribute: false }) rowParts?: (event: SignedEvent, first: boolean) => AgendaRowParts;

  /** Events as previews in boxes of this size instead of rows (#801) */
  @property({ attribute: false }) itemSize?: PreviewSize;

  /** The event open in full: its address and the day it was opened on */
  @state() _open?: { address: string; date: string };

  override render() {
    const { ctx, window, messages, rowParts } = this;
    if (!window || !(ctx || rowParts)) return nothing;
    const threads = this.threads as FeedThread[];
    const threadByRoot = new Map(threads.map((thread) => [thread.root, thread]));
    const roots = threads.map((thread) => thread.root);
    const days = groupEventsByDay(roots, window);
    const open = this._open;
    const listed = new Set<string>();
    const renderEvent = (event: (typeof roots)[number], date: string) => {
      const item = agendaItem(event, date, eventTimeZone(event, window));
      const isOpen = open?.address === item.address && open.date === date;
      const parts = rowParts?.(event, !listed.has(item.address));
      listed.add(item.address);
      const thread = ctx && threadByRoot.get(event);
      const opened = parts ? parts.opened : thread && renderFeedThread(thread, ctx);
      return html`${renderAgendaRow(item, {
        open: isOpen,
        isDraft: !!draftOf(event),
        // The app's page of an event reads it from the relays: a draft opens here
        eventHref: draftOf(event) ? undefined : this.eventHref,
        messages,
        lead: parts?.lead,
        badge: parts?.badge,
        onToggle: () => {
          this._open = isOpen ? undefined : { address: item.address, date };
        },
      })}${isOpen && opened ? html`<div class="agenda-open">${opened}</div>` : nothing}`;
    };
    const size = this.itemSize;
    if (size) void import('@stufftr/web/post-previews');
    /** A day's events as previews, each with its time that day */
    const previews = (events: typeof roots, date: string) => {
      const times = new Map(
        events.map((event) => {
          const item = agendaItem(event, date, eventTimeZone(event, window));
          return [event.id, agendaWhen(item, messages)];
        })
      );
      const threads = events.flatMap((event) => threadByRoot.get(event) ?? []);
      return html`<str-post-previews
        .threads=${threads}
        .ctx=${ctx}
        .size=${size}
        .times=${times}
      ></str-post-previews>`;
    };
    return html`
      <div class="agenda-loading" role="status">${this.loading ? messages.loading : ''}</div>
      ${this.month ? renderMonthGrid(roots, window, messages) : nothing}
      <div
        class="agenda-days ${this.loading ? 'stale' : ''}"
        aria-busy=${this.loading ? 'true' : 'false'}
      >
        ${
          days.length === 0
            ? this.loading
              ? nothing
              : html`<div class="empty str-empty">${messages.empty}</div>`
            : days.map(
                ({ date, events }) => html`
                  <section class="agenda-day" data-date=${date}>
                    <h3 class="agenda-date">${formatAgendaDate(date)}</h3>
                    ${size ? previews(events, date) : events.map((event) => renderEvent(event, date))}
                  </section>
                `
              )
        }
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-calendar-days': NostrCalendarDays;
  }
}
