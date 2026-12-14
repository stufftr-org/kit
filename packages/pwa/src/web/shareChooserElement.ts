/**
 * <str-share-chooser>: listens for incoming shares (`followShareActions` from `/browser`) and
 * opens a `<str-dialog>` when several registered share actions match (#563).
 */

import '@stufftr/ui/web/dialog';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { followShareActions, runShareAction } from '../browser/shareActions';
import type { SharedPayload } from '../share';
import type { ShareAction } from '../shareActions';
import { DEFAULT_SHARE_CHOOSER_MESSAGES, type ShareChooserMessages } from './shareChooserMessages';
import { shareChooserStyles } from './shareChooserStyles';

@customElement('str-share-chooser')
export class NostrShareChooser extends StrElement {
  static override styles = [...strStyles, shareChooserStyles];

  @property({ attribute: false }) messages: ShareChooserMessages = DEFAULT_SHARE_CHOOSER_MESSAGES;

  @state() _payload?: SharedPayload;
  @state() _actions: readonly ShareAction[] = [];
  _stop?: () => void;

  override connectedCallback(): void {
    super.connectedCallback();
    this._stop = followShareActions((payload, actions) => {
      this._payload = payload;
      this._actions = actions;
    });
  }

  override disconnectedCallback(): void {
    this._stop?.();
    this._stop = undefined;
    super.disconnectedCallback();
  }

  _pick(action: ShareAction): void {
    const payload = this._payload;
    this._close();
    if (payload) void runShareAction(action, payload);
  }

  _close(): void {
    this._payload = undefined;
    this._actions = [];
  }

  override render() {
    if (!this._payload || this._actions.length === 0) return nothing;
    const m = this.messages;
    return html`<str-dialog open heading=${m.heading} @close=${() => this._close()}>
      <p class="str-hint">${m.hint}</p>
      <div class="list">
        ${this._actions.map(
          (action) => html`<button
            type="button"
            class="str-list-item"
            part="card"
            @click=${() => this._pick(action)}
          >
            <div>
              <div class="label">${action.label}</div>
              ${action.description ? html`<div class="desc">${action.description}</div>` : nothing}
            </div>
          </button>`
        )}
      </div>
    </str-dialog>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-share-chooser': NostrShareChooser;
  }
}
