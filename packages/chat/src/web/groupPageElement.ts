/**
 * <str-chat-group-page>: a group's own page (#868), from its "Details", for who may set it: the
 * page it has, and a search for another one. It finds pages with the app's search for manifests
 * (`registerMenuSearch`), and takes a pasted address without it. Parts: `error`, `button`, `input`,
 * `menu`.
 */

import { fetchManifestAt } from '@stufftr/manifest/lookup';
import { listMenuSearches, MANIFEST_SEARCH } from '@stufftr/plugins/menu';
import { isManifestDraft } from '@stufftr/posts/browser';
import { StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/search-box';
import type { BoxSearch, SearchPick } from '@stufftr/ui/web/search-box';
import { css, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { groupPagesOf } from '../browser/history';
import type { Chat } from '../chat';
import { type ChatMessages, DEFAULT_CHAT_MESSAGES } from '../chatMessages';
import { isPageAddress } from '../groupPage';

@customElement('str-chat-group-page')
export class StrChatGroupPage extends StrElement {
  static override styles = [
    ...strStyles,
    css`
      :host {
        display: flex;
        flex-direction: column;
        gap: var(--str-space-3);
      }
      p {
        margin: 0;
      }
      .page {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--str-space-2);
        overflow-wrap: anywhere;
      }
    `,
  ];

  @property({ attribute: false }) chat?: Chat;
  @property() conversation = '';
  @property({ attribute: false }) messages: ChatMessages = DEFAULT_CHAT_MESSAGES;

  @state() _page?: string;
  @state() _name = '';
  @state() _busy = false;
  @state() _error = '';

  /** The details give it its chat before they show it */
  override connectedCallback(): void {
    super.connectedCallback();
    void this._load();
  }

  async _load(): Promise<void> {
    const page = this.chat && groupPagesOf(this.chat.pubkey)?.page(this.conversation);
    this._page = page;
    this._name = '';
    if (!page) return;
    const name = (await fetchManifestAt(page).catch(() => undefined))?.metadata?.name;
    if (page === this._page) this._name = name ?? '';
  }

  async _set(page: string | undefined): Promise<void> {
    const { chat, messages: m } = this;
    const pages = chat && groupPagesOf(chat.pubkey);
    if (!pages || this._busy) return;
    if (page && isManifestDraft(page)) {
      this._error = m.groupPageDraft;
      return;
    }
    this._busy = true;
    this._error = '';
    try {
      const set = await pages.set(this.conversation, page);
      if (!set.success) this._error = m.failed(set.error.message);
    } catch (error) {
      // The signer said no
      this._error = m.failed(error instanceof Error ? error.message : String(error));
    }
    this._busy = false;
    await this._load();
  }

  get _search(): BoxSearch {
    const manifests = listMenuSearches().find(({ id }) => id === MANIFEST_SEARCH);
    return {
      id: MANIFEST_SEARCH,
      label: this.messages.groupPageSearch,
      search: async (query) => (await manifests?.search(query)) ?? [],
      exact: (query) => {
        const id = query.trim();
        return isPageAddress(id) ? { id, label: id } : undefined;
      },
    };
  }

  override render() {
    const { messages: m, _page: page, _busy: busy } = this;
    return html`<p class="str-hint">${m.groupPageAbout}</p>
      ${
        page
          ? html`<div class="page">
              <span>${this._name || page}</span>
              <button
                type="button"
                class="str-button str-outlined str-small"
                part="button"
                ?disabled=${busy}
                @click=${() => void this._set(undefined)}
              >
                ${m.groupPageRemove}
              </button>
            </div>`
          : html`<p>${m.groupPageNone}</p>`
      }
      <str-search-box
        .searches=${[this._search]}
        placeholder=${m.groupPageHint}
        exportparts="input, menu, avatar"
        @str-search-pick=${(e: CustomEvent<SearchPick>) => {
          e.stopPropagation();
          void this._set(e.detail.result.id);
        }}
      ></str-search-box>
      ${this._error ? html`<div class="str-message str-error" part="error" role="alert">${this._error}</div>` : nothing}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-chat-group-page': StrChatGroupPage;
  }
}
