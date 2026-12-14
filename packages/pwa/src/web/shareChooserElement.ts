/**
 * <str-share-chooser>: listens for incoming shares (`onShare`) and dispatches them to
 * registered share actions (`registerShareAction`). Auto-runs when one matches; opens a
 * `<str-dialog>` when several match, placing the last-used action first (#563).
 */

import '@stufftr/ui/web/dialog';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { onShare } from '../browser';
import type { SharedPayload } from '../share';
import { type ShareAction, shareActionsFor } from '../shareActions';
import { DEFAULT_SHARE_CHOOSER_MESSAGES, type ShareChooserMessages } from './shareChooserMessages';
import { shareChooserStyles } from './shareChooserStyles';

const LAST_ACTION_KEY = 'stufftr:last-share-action';

const readLastAction = (): string | undefined => {
  try {
    return localStorage.getItem(LAST_ACTION_KEY) ?? undefined;
  } catch {
    return undefined;
  }
};

const saveLastAction = (id: string): void => {
  try {
    localStorage.setItem(LAST_ACTION_KEY, id);
  } catch {
    // Storage may be unavailable in private browsing
  }
};

@customElement('str-share-chooser')
export class NostrShareChooser extends StrElement {
  static override styles = [...strStyles, shareChooserStyles];

  @property({ attribute: false }) messages: ShareChooserMessages = DEFAULT_SHARE_CHOOSER_MESSAGES;

  @state() _payload?: SharedPayload;
  @state() _actions: readonly ShareAction[] = [];
  _stop?: () => void;

  override connectedCallback(): void {
    super.connectedCallback();
    this._stop = onShare((payload) => this._handle(payload));
  }

  override disconnectedCallback(): void {
    this._stop?.();
    this._stop = undefined;
    super.disconnectedCallback();
  }

  _handle(payload: SharedPayload): void {
    const matches = shareActionsFor(payload, readLastAction());
    if (matches.length === 0) return;
    if (matches.length === 1) {
      const only = matches[0];
      if (only) {
        saveLastAction(only.id);
        void only.run(payload);
      }
      return;
    }
    this._payload = payload;
    this._actions = matches;
  }

  _pick(action: ShareAction): void {
    const payload = this._payload;
    this._payload = undefined;
    this._actions = [];
    if (!payload) return;
    saveLastAction(action.id);
    void action.run(payload);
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
