/**
 * <str-community-preview>: what an invite link leads to, before joining: `.community`
 * (`{ title, picture?, about? }`; undefined while it loads), Join and Cancel. Fires `str-join` and
 * `str-cancel`. Plain data: it knows neither the link nor the transport. See the README.
 */

import { avatar, StrElement, strStyles } from '@stufftr/ui/web';
import { css, html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { type ChatMessages, DEFAULT_CHAT_MESSAGES } from '../chatMessages';
import type { CommunityPreview } from '../types';

@customElement('str-community-preview')
export class StrCommunityPreview extends StrElement {
  static override styles = [
    ...strStyles,
    css`
      :host {
        display: block;
      }
      .preview {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: var(--str-space-3);
        padding: var(--str-space-4);
        text-align: center;
      }
      h3,
      p {
        margin: 0;
        overflow-wrap: anywhere;
      }
      .str-avatar {
        width: 4rem;
        height: 4rem;
        font-size: var(--str-text-xl);
      }
    `,
  ];

  @property({ attribute: false }) community?: CommunityPreview;
  /** Joining: the buttons wait */
  @property({ type: Boolean }) pending = false;
  /** On a page there is nothing to go back to */
  @property({ type: Boolean, attribute: 'no-cancel' }) noCancel = false;
  @property() error = '';
  @property({ attribute: false }) messages: ChatMessages = DEFAULT_CHAT_MESSAGES;

  _fire(name: 'str-join' | 'str-cancel'): void {
    this.dispatchEvent(new CustomEvent(name, { bubbles: true, composed: true }));
  }

  override render() {
    const { community, messages: m, pending, error } = this;
    const title = community?.title || m.community;
    const picture = community?.picture?.startsWith('https://') ? community.picture : undefined;
    return html`<div class="preview" part="content">
      ${error ? html`<div class="str-message str-error" role="alert">${error}</div>` : nothing}
      ${
        community
          ? html`${avatar(title, picture)}
            <h3 class="str-title" part="title">${m.joinCommunity(title)}</h3>
            ${community.about ? html`<p>${community.about}</p>` : nothing}`
          : error
            ? nothing
            : html`<div class="str-loading" role="status">${m.loading}</div>`
      }
      <div class="str-toolbar">
        ${
          this.noCancel
            ? nothing
            : html`<button type="button" class="str-button str-text" part="button" @click=${() => this._fire('str-cancel')}>
                ${m.cancel}
              </button>`
        }
        <button
          type="button"
          class="str-button str-filled"
          part="button primary"
          ?disabled=${pending || !community}
          @click=${() => this._fire('str-join')}
        >
          ${pending ? m.joining : m.join}
        </button>
      </div>
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-community-preview': StrCommunityPreview;
  }
}
