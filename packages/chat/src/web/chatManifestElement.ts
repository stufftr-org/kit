/**
 * <str-chat-group-manifest>: a group's own manifest (#868), from its "Details", for who may set it: the
 * manifest it has, and a search for another one. It finds manifests with the app's search for manifests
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
import { chatManifestsOf } from '../browser/history';
import type { Chat } from '../chat';
import { isManifestAddress } from '../chatManifest';
import { type ChatMessages, DEFAULT_CHAT_MESSAGES } from '../chatMessages';

@customElement('str-chat-group-manifest')
export class StrChatGroupManifest extends StrElement {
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
      .manifest {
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

  @state() _manifest?: string;
  @state() _name = '';
  @state() _busy = false;
  @state() _error = '';

  /** The details give it its chat before they show it */
  override connectedCallback(): void {
    super.connectedCallback();
    void this._load();
  }

  async _load(): Promise<void> {
    const manifest = this.chat && chatManifestsOf(this.chat.pubkey)?.manifest(this.conversation);
    this._manifest = manifest;
    this._name = '';
    if (!manifest) return;
    const name = (await fetchManifestAt(manifest).catch(() => undefined))?.metadata?.name;
    if (manifest === this._manifest) this._name = name ?? '';
  }

  async _set(manifest: string | undefined): Promise<void> {
    const { chat, messages: m } = this;
    const manifests = chat && chatManifestsOf(chat.pubkey);
    if (!manifests || this._busy) return;
    if (manifest && isManifestDraft(manifest)) {
      this._error = m.chatManifestDraft;
      return;
    }
    this._busy = true;
    this._error = '';
    try {
      const set = await manifests.set(this.conversation, manifest);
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
      label: this.messages.chatManifestSearch,
      search: async (query) => (await manifests?.search(query)) ?? [],
      exact: (query) => {
        const id = query.trim();
        return isManifestAddress(id) ? { id, label: id } : undefined;
      },
    };
  }

  override render() {
    const { messages: m, _manifest: manifest, _busy: busy } = this;
    return html`<p class="str-hint">${m.chatManifestAbout}</p>
      ${
        manifest
          ? html`<div class="manifest">
              <span>${this._name || manifest}</span>
              <button
                type="button"
                class="str-button str-outlined str-small"
                part="button"
                ?disabled=${busy}
                @click=${() => void this._set(undefined)}
              >
                ${m.chatManifestRemove}
              </button>
            </div>`
          : html`<p>${m.chatManifestNone}</p>`
      }
      <str-search-box
        .searches=${[this._search]}
        placeholder=${m.chatManifestHint}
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
    'str-chat-group-manifest': StrChatGroupManifest;
  }
}
