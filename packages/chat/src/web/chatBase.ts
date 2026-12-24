/** What the chat elements share: whose chat they show, and keeping up with it */

import { hasNostrSigner, onKnownPublicKeyChange } from '@stufftr/signer';
import { StrElement } from '@stufftr/ui/web';
import { html, type PropertyValues, type TemplateResult } from 'lit';
import { property, state } from 'lit/decorators.js';
import { pageChat } from '../browser/chats';
import type { Chat, ChatListener } from '../chat';
import { type ChatMessages, DEFAULT_CHAT_MESSAGES } from '../chatMessages';

interface Bridge {
  getAuthState: () => { loggedIn: boolean };
}

const bridge = () => (globalThis as { NostrBridge?: Bridge }).NostrBridge;

export abstract class ChatElement extends StrElement {
  /** The chat shown; default: the one of whoever is signed in on the page */
  @property({ attribute: false }) chat?: Chat;
  /** Overrides of DEFAULT_CHAT_MESSAGES (e.g. translations) */
  @property({ attribute: false }) messages?: Partial<ChatMessages>;
  /** `dark` or `light`; default: the page's */
  @property({ reflect: true }) theme?: string;

  @state() _chat?: Chat;
  @state() _ready = false;
  /** The user signed out: the signer isn't asked again, it would open its sign-in */
  _signedOut = false;
  _stop?: () => void;
  _unfollow?: () => void;

  get _m(): ChatMessages {
    return { ...DEFAULT_CHAT_MESSAGES, ...this.messages };
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this._unfollow = onKnownPublicKeyChange((pubkey) => {
      this._signedOut = !pubkey;
      void this._connect();
    });
    void this._connect();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this._unfollow?.();
    this._stop?.();
    this._chat = undefined;
  }

  override willUpdate(changed: PropertyValues): void {
    if (changed.has('theme')) this.classList.toggle('dark', this.theme === 'dark');
    if (changed.has('chat') && this.hasUpdated) void this._connect();
  }

  /** The chat without a signed-in user, if the element has one */
  _guest(): Promise<Chat> | undefined {
    return undefined;
  }

  async _connect(): Promise<void> {
    const isOut = () => this._signedOut || bridge()?.getAuthState().loggedIn === false;
    const asked = this.chat || isOut() || !hasNostrSigner() ? undefined : pageChat();
    const found = await asked?.catch(() => undefined);
    const own = this.chat ?? (isOut() ? undefined : found);
    const chat = own ?? (await this._guest()?.catch(() => undefined));
    this._ready = true;
    if (!this.isConnected || chat === this._chat) return;
    this._stop?.();
    this._chat = chat;
    this._stop = chat?.subscribe(this._changed);
    this._started();
  }

  /** Another chat is shown */
  _started(): void {}

  _changed: ChatListener = () => this.requestUpdate();

  /** While there's no chat: loading, or a hint to sign in (the page's own widget signs in) */
  _signIn(): TemplateResult {
    const m = this._m;
    if (!this._ready) return html`<div class="str-loading">${m.loading}</div>`;
    return html`<div class="str-empty">
      <p>${m.signInHint}</p>
    </div>`;
  }
}
