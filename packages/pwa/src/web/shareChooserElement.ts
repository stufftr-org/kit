/**
 * <str-share-chooser>: listens for incoming shares (`followShareActions` from `/browser`) and
 * opens a `<str-dialog>` when several registered share actions match (#563): one search field for
 * those with a `search`, e.g. chats and post types (#1005), the others as a list above it.
 */

import type { SearchResult } from '@stufftr/ui';
import '@stufftr/ui/web/dialog';
import '@stufftr/ui/web/search-box';
import { StrElement, strStyles } from '@stufftr/ui/web';
import type { SearchPick } from '@stufftr/ui/web/search-box';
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

  _pick(action: ShareAction, found?: SearchResult): void {
    const payload = this._payload;
    this._close();
    if (payload) void runShareAction(action, payload, found);
  }

  _close(): void {
    this._payload = undefined;
    this._actions = [];
  }

  _found({ search, result }: SearchPick): void {
    const action = this._actions.find(({ id }) => id === search);
    if (action) this._pick(action, result);
  }

  override render() {
    if (!this._payload || this._actions.length === 0) return nothing;
    const m = this.messages;
    const searches = this._actions.flatMap(({ id, search }) => (search ? [{ ...search, id }] : []));
    return html`<str-dialog open heading=${m.heading} @close=${() => this._close()}>
      <p class="str-hint">${m.hint}</p>
      <div class="list">
        ${this._actions
          .filter(({ search }) => !search)
          .map(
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
      ${
        searches.length > 0
          ? html`<str-search-box
              exportparts="input, menu, avatar"
              .searches=${searches}
              @str-search-pick=${(e: CustomEvent<SearchPick>) => this._found(e.detail)}
            ></str-search-box>`
          : nothing
      }
    </str-dialog>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-share-chooser': NostrShareChooser;
  }
}
