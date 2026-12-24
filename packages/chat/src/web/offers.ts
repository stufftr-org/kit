/**
 * <str-chat-offers>: in the chat list, once the user has a chat, offers what the app has and the
 * user hasn't turned on, one at a time: notifications of new messages (when the app shows them,
 * `showNotifications`, and the browser hasn't asked yet), then sync (when the app gave it to
 * `startChatHistory` and it's off). "Turn on" asks in the user's click, as browsers require; for
 * sync it fires `chat-sync-show`, and the list's <str-chat-sync> shows the steps until it's ready.
 * "Not now" hides an offer for a week on this device. Parts: `button`.
 */

import { moveLegacyKeys } from '@stufftr/signer';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { css, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { offerableSync, onHistorySync } from '../browser/history';
import { allowNotifications, mayOfferNotifications } from '../browser/notify';
import { type ChatMessages, DEFAULT_CHAT_MESSAGES } from '../chatMessages';

type Offer = 'notify' | 'sync';

/** How long "Not now" hides an offer */
const LATER_MS = 7 * 24 * 60 * 60 * 1000;
const laterKey = (offer: Offer) => `stufftr-chat:offer-later:${offer}`;

const isLater = (offer: Offer): boolean => {
  try {
    moveLegacyKeys();
    return Date.now() - Number(localStorage.getItem(laterKey(offer)) ?? 0) < LATER_MS;
  } catch {
    return false;
  }
};

const setLater = (offer: Offer): void => {
  try {
    localStorage.setItem(laterKey(offer), String(Date.now()));
  } catch {
    // private mode: it's hidden for this page only
  }
};

@customElement('str-chat-offers')
export class StrChatOffers extends StrElement {
  static override styles = [
    ...strStyles,
    css`
      .notice {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--str-space-2);
        margin: var(--str-space-2) var(--str-space-3);
      }
      span {
        flex: 1;
        min-width: 10rem;
      }
    `,
  ];

  /** The account whose chats are listed */
  @property() pubkey = '';
  /** The user has a chat: offers wait until then */
  @property({ type: Boolean, attribute: false }) hasChats = false;
  @property({ attribute: false }) messages: ChatMessages = DEFAULT_CHAT_MESSAGES;

  /** Offers hidden in this page (answered, or "Not now") */
  @state() _hidden: ReadonlySet<Offer> = new Set();
  _stop?: () => void;

  override connectedCallback(): void {
    super.connectedCallback();
    this._stop = onHistorySync(() => this.requestUpdate());
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this._stop?.();
  }

  get _offer(): Offer | undefined {
    if (!this.hasChats) return undefined;
    const open = (offer: Offer) => !this._hidden.has(offer) && !isLater(offer);
    if (open('notify') && mayOfferNotifications()) return 'notify';
    if (open('sync') && offerableSync(this.pubkey)) return 'sync';
    return undefined;
  }

  _hide(offer: Offer): void {
    this._hidden = new Set([...this._hidden, offer]);
  }

  async _turnOn(offer: Offer): Promise<void> {
    this._hide(offer);
    if (offer === 'notify') {
      await allowNotifications();
      return;
    }
    // Asked in the click: the signer may open a window
    void offerableSync(this.pubkey)?.turnOn?.();
    this.dispatchEvent(new CustomEvent('chat-sync-show', { bubbles: true, composed: true }));
  }

  override render() {
    const m = this.messages;
    const offer = this._offer;
    if (!offer) return nothing;
    return html`<div class="notice str-message str-info" role="status">
      <span>${offer === 'notify' ? m.notifyOffer : m.syncOffer}</span>
      <button
        type="button"
        class="str-button str-tonal str-small"
        part="button"
        @click=${() => void this._turnOn(offer)}
      >
        ${m.offerTurnOn}
      </button>
      <button
        type="button"
        class="str-button str-text str-small"
        part="button"
        @click=${() => {
          setLater(offer);
          this._hide(offer);
        }}
      >
        ${m.offerLater}
      </button>
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-chat-offers': StrChatOffers;
  }
}
