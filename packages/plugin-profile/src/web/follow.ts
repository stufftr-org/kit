/**
 * <str-follow>: follows a person (`person`: npub, nprofile or hex key), or unfollows them: the
 * reader's follow list (kind 3), changed only when it was found. Nothing shows for the reader
 * themselves. Signed out, a click asks to sign in. Parts: `button`, `error`.
 */

import { knownPublicKey, onKnownPublicKeyChange } from '@stufftr/signer';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { css, html, nothing, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { personFromText } from '../core';
import { addPersonToList, removePersonFromList } from '../ownPeople';
import { onFollowsChange, readFollows } from '../people';
import { DEFAULT_PERSON_MESSAGES, type PersonMessages } from './personMessages';

@customElement('str-follow')
export class StrFollow extends StrElement {
  static override styles = [
    ...strStyles,
    css`
      :host {
        display: inline-block;
      }
    `,
  ];

  @property() person = '';
  @property({ attribute: false }) messages: Partial<PersonMessages> = {};

  @state() _isFollowed = false;
  @state() _busy = false;
  @state() _error = '';

  _stops: readonly (() => void)[] = [];

  get _pubkey(): string | undefined {
    return personFromText(this.person)?.pubkey;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    const read = () => void this._read();
    this._stops = [onKnownPublicKeyChange(read), onFollowsChange(read)];
    read();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    for (const stop of this._stops) stop();
  }

  override willUpdate(changed: PropertyValues): void {
    if (changed.has('person') && this.hasUpdated) void this._read();
  }

  async _read(): Promise<void> {
    const [self, pubkey] = [knownPublicKey(), this._pubkey];
    const follows = self && pubkey ? await readFollows(self) : [];
    // Another person or reader by now
    if (self !== knownPublicKey() || pubkey !== this._pubkey) return;
    this._isFollowed = !!pubkey && follows.includes(pubkey);
    this.requestUpdate();
  }

  async _toggle(pubkey: string): Promise<void> {
    this._busy = true;
    this._error = '';
    const change = this._isFollowed ? removePersonFromList : addPersonToList;
    const result = await change(pubkey, { kind: 3 });
    this._busy = false;
    if (!result.success) this._error = result.error.message;
  }

  override render() {
    const pubkey = this._pubkey;
    if (!pubkey || pubkey === knownPublicKey()) return nothing;
    const m = { ...DEFAULT_PERSON_MESSAGES, ...this.messages };
    const isOn = this._isFollowed;
    return html`<button
        type="button"
        class="str-button ${isOn ? 'str-outlined' : 'str-filled'}"
        part="button"
        title=${isOn ? m.unfollow : m.follow}
        aria-pressed=${isOn}
        ?disabled=${this._busy}
        @click=${() => void this._toggle(pubkey)}
      >
        ${isOn ? m.following : m.follow}
      </button>
      ${this._error ? html`<p class="str-message str-error" part="error" role="alert">${m.failed(this._error)}</p>` : nothing}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-follow': StrFollow;
  }
}
