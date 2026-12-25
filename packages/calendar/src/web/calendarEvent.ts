/**
 * @stufftr/calendar - <str-calendar-event>
 *
 * One calendar event by its address (`.address`, `31922|31923:<pubkey>:<d-tag>`): web's
 * <str-post-address> with the events' post type (registered for their kinds), which loads the newest version and shows it
 * (title, date, place, participants, RSVP, Add to calendar, .ics). The calendar's kind view: a post linking an event
 * (`nostr:naddr…`) shows it like this. With `thread`, an event's own page: its comments,
 * reactions and update comments too (a <str-post-feed> of the one event). An event's page
 * with lists (its photos, its performers' other gigs) is a `StrPost` with its `address`
 * (`<str-post>` of `@stufftr/web/render`, #698).
 */

import type { Envelope } from '@stufftr/manifest/envelope';
import '@stufftr/plugin-media/web';
import { strExportParts } from '@stufftr/ui';
import { StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/web';
import { css, html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { isCalendarEventAddress } from '../rsvp';

@customElement('str-calendar-event')
export class NostrCalendarEvent extends StrElement {
  static override styles = [
    ...strStyles,
    css`
      :host {
        display: block;
      }
    `,
  ];

  @property() address = '';
  @property({ type: Array }) relays?: string[];
  /** `false`: its posts don't read their post types from the relays those name (`StrPost`'s) */
  @property({ attribute: false }) manifestRelays?: boolean;
  /**
   * Passed to `<str-post-address>`: the post type it is drawn with, or one as written, drawn when
   * the event names it (review 6472229869); else the type it names, or its kind's
   */
  @property({ attribute: 'post-type' }) postType?: string;
  @property({ attribute: false }) envelope?: Envelope;
  /** With its comments, reactions and update comments (others' suggested changes) */
  @property({ type: Boolean }) thread = false;
  /**
   * An Edit button: its author republishes the event, anyone else suggests the changes as an
   * update comment (applied for the event's editors)
   */
  @property({ type: Boolean }) editable = false;

  override render() {
    if (!isCalendarEventAddress(this.address)) return nothing;
    return html`<str-post-address
      exportparts=${strExportParts}
      .address=${this.address}
      .relays=${this.relays}
      .manifestRelays=${this.manifestRelays}
      .postType=${this.postType}
      .envelope=${this.envelope}
      .thread=${this.thread}
      .editable=${this.editable}
    ></str-post-address>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-calendar-event': NostrCalendarEvent;
  }
}
