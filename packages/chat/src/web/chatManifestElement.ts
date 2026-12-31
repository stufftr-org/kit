/**
 * <str-chat-group-manifest>: a group's own manifest (#868), from its "Details", for who may set it: the
 * manifest it has, and a search for another one. A draft can be given to the group only. It finds manifests with the app's search for manifests
 * (`registerMenuSearch`), and takes a pasted address without it. Parts: `error`, `button`, `input`,
 * `menu`.
 */

import type { Envelope } from '@stufftr/manifest/envelope';
import { canonicalAddress, fetchManifestAt } from '@stufftr/manifest/lookup';
import { isPrivateManifest } from '@stufftr/manifest/privateManifests';
import { listMenuSearches, MANIFEST_SEARCH } from '@stufftr/plugins/menu';
import { followManifestDrafts, type ManifestDraft, manifestDrafts } from '@stufftr/posts/browser';
import { StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/search-box';
import type { BoxSearch, SearchPick } from '@stufftr/ui/web/search-box';
import { css, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { chatManifestsOf } from '../browser/history';
import type { Chat } from '../chat';
import { isManifestAddress } from '../chatManifest';
import { type ChatMessages, DEFAULT_CHAT_MESSAGES } from '../chatMessages';

const nameOf = (manifest: Envelope): string => manifest.metadata?.name ?? manifest.id;

const draftAt = (address: string): ManifestDraft | undefined => {
  const at = canonicalAddress(address);
  return manifestDrafts().find((draft) => draft.address === at);
};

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
      .give {
        align-self: start;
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
  /** A draft that was picked, to give to the group */
  @state() _draft?: ManifestDraft;
  /** The user's draft of the group's manifest, when it says something else */
  @state() _changed?: ManifestDraft;

  /** The details give it its chat before they show it */
  override connectedCallback(): void {
    super.connectedCallback();
    void this._load();
    // Whether the user has a draft of it
    void followManifestDrafts().then(() => this._load());
  }

  async _load(): Promise<void> {
    const manifest = this.chat && chatManifestsOf(this.chat.pubkey)?.manifest(this.conversation);
    this._manifest = manifest;
    this._name = '';
    this._changed = undefined;
    if (!manifest) return;
    const name = (await fetchManifestAt(manifest).catch(() => undefined))?.metadata?.name;
    if (manifest !== this._manifest) return;
    this._name = name ?? '';
    this._changed = this._onlyGroup ? this._changes(manifest) : undefined;
  }

  get _onlyGroup(): boolean {
    return !!this._manifest && isPrivateManifest(this._manifest);
  }

  _changes(address: string): ManifestDraft | undefined {
    const draft = draftAt(address);
    const given = this.chat && chatManifestsOf(this.chat.pubkey)?.own(this.conversation);
    return draft && JSON.stringify(draft.manifest) !== JSON.stringify(given) ? draft : undefined;
  }

  _pick(address: string): void {
    this._error = '';
    this._draft = draftAt(address);
    if (!this._draft) void this._set(address);
  }

  /** Gives the group a draft; what it names has to be published, or the group can't open it */
  _give({ address, manifest }: ManifestDraft): void {
    const text = JSON.stringify(manifest);
    const named = manifestDrafts().filter(
      (other) => other.address !== address && text.includes(other.address)
    );
    if (named.length > 0) {
      const names = named.map((other) => nameOf(other.manifest)).join(', ');
      this._error = this.messages.chatManifestNames(names);
      return;
    }
    void this._set(manifest);
  }

  async _set(manifest: string | Envelope | undefined): Promise<void> {
    const { chat, messages: m } = this;
    const manifests = chat && chatManifestsOf(chat.pubkey);
    if (!manifests || this._busy) return;
    this._busy = true;
    this._error = '';
    try {
      const set = await manifests.set(this.conversation, manifest);
      if (set.success) this._draft = undefined;
      else this._error = m.failed(set.error.message);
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

  _giveButton(draft: ManifestDraft, text: string, label: string) {
    return html`<p>${text}</p>
      <button
        type="button"
        class="str-button str-small give"
        part="button"
        ?disabled=${this._busy}
        @click=${() => this._give(draft)}
      >
        ${label}
      </button>`;
  }

  override render() {
    const {
      messages: m,
      _manifest: manifest,
      _busy: busy,
      _draft: draft,
      _changed: changed,
    } = this;
    return html`<p class="str-hint">${m.chatManifestAbout}</p>
      ${
        manifest
          ? html`<div class="manifest">
              <span
                >${this._name || manifest}${
                  this._onlyGroup
                    ? html`<br /><small class="str-hint">${m.chatManifestOnlyGroup}</small>`
                    : nothing
                }</span
              >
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
      ${changed && !draft ? this._giveButton(changed, m.chatManifestChanged, m.chatManifestUpdate) : nothing}
      <str-search-box
        .searches=${[this._search]}
        placeholder=${m.chatManifestHint}
        exportparts="input, menu, avatar"
        @str-search-pick=${(e: CustomEvent<SearchPick>) => {
          e.stopPropagation();
          this._pick(e.detail.result.id);
        }}
      ></str-search-box>
      ${
        draft
          ? this._giveButton(draft, m.chatManifestDraft(nameOf(draft.manifest)), m.chatManifestGive)
          : nothing
      }
      ${this._error ? html`<div class="str-message str-error" part="error" role="alert">${this._error}</div>` : nothing}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-chat-group-manifest': StrChatGroupManifest;
  }
}
