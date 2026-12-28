/**
 * <str-event-duplicates> (`StrEventDuplicates`, #956): placed in a calendar event's form, the events
 * already on Nostr that may be the one being added, each with why (`findEventDuplicates`); one
 * opens in a dialog, to answer there instead. Drawn while composing only, and only when something
 * was found. A post for a private space isn't searched: its day and pages would go to relays.
 * Publishing asks again; `no-similar` on the post or around it turns both off. Parts: `button`, and the dialog's.
 */

import { debounced } from '@stufftr/core/helpers/debounced';
import { addressOfEvent } from '@stufftr/core/nostr/address';
import { knownPublicKey, type SignedEvent } from '@stufftr/signer';
import { strExportParts } from '@stufftr/ui';
import { isWithin, StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/dialog';
import { drawnMode, followDrawing, postsAround, postValuesOf } from '@stufftr/web/posts-around';
import { css, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { ref } from 'lit/directives/ref.js';
import {
  DEFAULT_EVENT_DUPLICATE_MESSAGES,
  type EventDuplicateMessages,
} from '../duplicateMessages';
import {
  duplicateTitle,
  type EventDuplicate,
  type EventFacts,
  eventFacts,
  findEventDuplicates,
} from '../duplicates';
import { eventDifferences } from '../eventDifferences';
import './calendarEvent';
import { keptApart } from './keptApart';

/** How long the values rest before relays are asked */
const REST_MS = 1200;

@customElement('str-event-duplicates')
export class StrEventDuplicates extends StrElement {
  static override styles = [
    ...strStyles,
    css`
      :host {
        display: block;
      }
      :host([hidden]) {
        display: none;
      }
      ul {
        margin: var(--str-space-1) 0;
        padding-left: var(--str-space-4);
      }
    `,
  ];

  /** Overrides for the user-facing text (e.g. translations) */
  @property({ attribute: false }) messages?: Partial<EventDuplicateMessages>;

  @state() _found: EventDuplicate<SignedEvent>[] = [];
  /** The address of the event opened */
  @state() _open?: string;
  /** The facts last asked for, to ask again only when they change */
  _asked = '';
  _searches = 0;
  /** The form's values now: where the events found differ is said as the author types */
  @state() _form?: EventFacts['form'];
  _searchSoon = debounced((facts: EventFacts) => void this._search(facts), REST_MS);

  _drawing = followDrawing(this, () => this._schedule());

  get _render() {
    return this._drawing.render;
  }

  get _m(): EventDuplicateMessages {
    return { ...DEFAULT_EVENT_DUPLICATE_MESSAGES, ...this.messages };
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this._searchSoon.cancel();
  }

  /** What the form says of the event; none when it isn't composed, or goes to a private space */
  _facts(): EventFacts | undefined {
    const post = this._render?.post;
    if (!post || drawnMode(this._render) !== 'compose') return undefined;
    if (isWithin(this, 'no-similar')) return undefined;
    const around = postsAround<Element & { space?: string; dTag?: string }>(this);
    if (around.some((p) => p.space)) return undefined;
    // An import again of the user's own event replaces it
    const pubkey = knownPublicKey();
    const d = around.find((p) => p.dTag)?.dTag;
    return eventFacts(post, postValuesOf(this._render), pubkey && d ? { pubkey, d } : undefined);
  }

  _schedule(): void {
    const facts = this._facts();
    this._form = facts?.form;
    const asked = facts ? JSON.stringify({ ...facts, form: undefined }) : '';
    if (asked === this._asked) return;
    this._asked = asked;
    this._searches++;
    this._searchSoon.cancel();
    if (facts) this._searchSoon(facts);
    else this._found = [];
  }

  async _search(facts: EventFacts): Promise<void> {
    const search = this._searches;
    const [found = []] = await findEventDuplicates([facts]);
    if (search === this._searches) this._found = found;
  }

  override willUpdate(): void {
    this.hidden = this._found.length === 0;
  }

  override render() {
    if (this._found.length === 0) return nothing;
    const m = this._m;
    return html`
      <div class="str-message str-warning" role="status">
        ${m.found}
        <ul>
          ${this._found.map(
            ({ event, reasons }) => html`<li>
              <button
                type="button"
                class="str-button str-text"
                part="button"
                @click=${() => {
                  this._open = addressOfEvent(event);
                }}
              >
                ${duplicateTitle(event, m)}
              </button>
              (${m.why(reasons)}) ${this._renderDiffers(event)}
            </li>`
          )}
        </ul>
        ${m.instead}
      </div>
      ${this._open ? this._renderOpen(this._open) : nothing}
    `;
  }

  _renderDiffers(event: SignedEvent) {
    const { post, values } = this._form ?? {};
    const differences = post && values ? eventDifferences(post, values, event) : [];
    if (differences.length === 0) return nothing;
    return html`<div class="str-hint">${this._m.differs(differences.map((d) => d.label))}</div>`;
  }

  _renderOpen(address: string) {
    const opened = this._found.find(({ event }) => addressOfEvent(event) === address);
    return html`<str-dialog
      open
      backdrop-close
      exportparts=${strExportParts}
      heading=${opened ? duplicateTitle(opened.event, this._m) : ''}
      .messages=${{ close: this._m.close }}
      @close=${() => {
        this._open = undefined;
      }}
    >
      <str-calendar-event
        ${ref(keptApart)}
        exportparts=${strExportParts}
        .address=${address}
      ></str-calendar-event>
    </str-dialog>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-event-duplicates': StrEventDuplicates;
  }
}
