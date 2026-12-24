/**
 * @stufftr/list - <str-list-view>
 *
 * Shows a list (`address`: `30003:<pubkey>:<d-tag>` or `10003:<pubkey>:`), or without it
 * the signed-in user's lists, with the title of each item. The owner can remove items
 * and delete sets (asked first, in a `<str-confirm-dialog>`).
 *
 * Dispatches 'str-list-item-select' with { detail: { item, list, title } } when an item is
 * clicked (the app decides what opening it means), and 'str-list-change' with
 * { detail: { list, deleted? } } after a list was published or deleted.
 */

import { formatAddress, parseAddress } from '@stufftr/core/nostr/address';
import { getPublicKey, hasNostrSigner, knownPublicKey } from '@stufftr/signer';
import { StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/confirm-dialog';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { fetchItemTitles } from '../itemTitles';
import { deleteList, fetchLists, fetchMyLists, removeFromList } from '../lists';
import { listTitle, listTitles } from '../listTitles';
import { BOOKMARK_SET_KIND, type BookmarkList, type ListItem } from '../types';
import { DEFAULT_LIST_MESSAGES, type ListMessages } from './listMessages';
import { listStyles } from './styles';

@customElement('str-list-view')
export class StrListView extends StrElement {
  static override styles = [...strStyles, listStyles];

  /** The list to show; empty: the signed-in user's lists */
  @property() address = '';
  /** Relays besides the list owner's own */
  @property({ type: Array }) relays?: string[];
  @property({ type: Object }) messages: Partial<ListMessages> = {};

  @state() _lists: BookmarkList[] | null = null;
  @state() _titles = new Map<string, string>();
  @state() _me = '';
  @state() _busy = false;
  @state() _error = '';
  /** The list the user is asked to delete */
  @state() _deleting?: BookmarkList;

  get _m(): ListMessages {
    return { ...DEFAULT_LIST_MESSAGES, ...this.messages };
  }

  override updated(changed: Map<string, unknown>): void {
    if (changed.has('address') || changed.has('relays')) void this._load();
  }

  _loads = 0;

  async _load(): Promise<void> {
    const load = ++this._loads;
    // An answer for an address or relays given before isn't shown (#705 review)
    const current = () => load === this._loads;
    this._lists = null;
    this._error = '';
    const options = { relays: this.relays };
    // `kind:pubkey:d` or an `naddr1…`
    const parts = this.address ? parseAddress(this.address) : undefined;
    const address = parts ? formatAddress(parts) : this.address;
    try {
      // Someone's list by its address: the reader's key only if already known, so viewing a
      // list never asks the signer (#705 review); their own lists ask
      const me = address
        ? (knownPublicKey() ?? '')
        : hasNostrSigner()
          ? await getPublicKey().catch(() => '')
          : '';
      if (!current()) return;
      this._me = me;
      if (!address && !me) {
        this._error = this._m.noSigner;
        return;
      }
      const lists = parts ? await fetchLists(parts.pubkey, options) : await fetchMyLists(options);
      if (!current()) return;
      this._lists = address ? lists.filter((l) => l.address === address) : lists;
      const titles = await fetchItemTitles(
        this._lists.flatMap((l) => l.items),
        this.relays
      );
      if (current()) this._titles = titles;
    } catch (error) {
      if (current())
        this._error = this._m.failed(error instanceof Error ? error.message : String(error));
    }
  }

  _changed(list: BookmarkList, deleted = false): void {
    this._lists = (this._lists ?? []).flatMap((l) =>
      l.address !== list.address ? [l] : deleted ? [] : [list]
    );
    this.dispatchEvent(
      new CustomEvent('str-list-change', {
        detail: deleted ? { list, deleted } : { list },
        bubbles: true,
        composed: true,
      })
    );
  }

  async _remove(list: BookmarkList, item: ListItem): Promise<void> {
    this._busy = true;
    const result = await removeFromList(list, item, { relays: this.relays });
    this._busy = false;
    if (result.success) this._changed(result.data);
    else this._error = this._m.failed(result.error.message);
  }

  /** Deletes `_deleting`, which the user confirmed */
  async _delete(): Promise<void> {
    const list = this._deleting;
    this._deleting = undefined;
    if (!list) return;
    this._busy = true;
    const result = await deleteList(list, { relays: this.relays });
    this._busy = false;
    if (result.success) this._changed(list, true);
    else this._error = this._m.failed(result.error.message);
  }

  _select(list: BookmarkList, item: ListItem, title: string): void {
    this.dispatchEvent(
      new CustomEvent('str-list-item-select', {
        detail: { item, list, title },
        bubbles: true,
        composed: true,
      })
    );
  }

  _renderList(list: BookmarkList) {
    const m = this._m;
    const own = list.pubkey === this._me;
    return html`
      <section class="list" part="card">
        <div class="list-header" part="header">
          <h3>${listTitles(this._lists ?? [], m).get(list.address) ?? listTitle(list, m)}</h3>
          <span class="count str-badge" part="badge">${m.itemCount(list.items.length)}</span>
          ${
            own && list.kind === BOOKMARK_SET_KIND
              ? html`<button class="str-button str-text str-small str-danger" part="button" ?disabled=${this._busy} @click=${() => {
                  this._deleting = list;
                }}>
                  ${m.deleteList}
                </button>`
              : nothing
          }
        </div>
        ${list.description ? html`<p class="list-description">${list.description}</p>` : nothing}
        ${
          list.items.length === 0
            ? html`<div class="str-hint">${m.emptyList}</div>`
            : html`<ul>
                ${list.items.map((item) => {
                  const title = this._titles.get(item.value) ?? m.unknownItem(item.value);
                  return html`<li>
                    <button class="item-title" @click=${() => this._select(list, item, title)}>
                      ${title}
                    </button>
                    ${
                      own
                        ? html`<button
                          class="str-button str-text str-small"
                          part="button"
                          ?disabled=${this._busy}
                          @click=${() => this._remove(list, item)}
                        >
                            ${m.remove}
                          </button>`
                        : nothing
                    }
                  </li>`;
                })}
              </ul>`
        }
      </section>
    `;
  }

  override render() {
    const m = this._m;
    if (this._error && !this._lists)
      return html`<div class="str-message str-error" part="error">${this._error}</div>`;
    if (!this._lists) return html`<div class="str-hint">${m.loading}</div>`;
    // The bookmarks list is always there; with nothing in it and no sets, say so instead
    const shown = this._lists.filter((l) => l.items.length > 0 || l.createdAt > 0);
    return html`
      ${this._error ? html`<div class="str-message str-error" part="error">${this._error}</div>` : nothing}
      ${shown.length === 0 ? html`<div class="str-hint">${m.noLists}</div>` : shown.map((l) => this._renderList(l))}
      ${this._renderAsk()}
    `;
  }

  _renderAsk() {
    const list = this._deleting;
    if (!list) return nothing;
    const m = this._m;
    return html`<str-confirm-dialog
      open
      variant="danger"
      message=${m.confirmDelete(listTitle(list, m))}
      confirm-label=${m.deleteList}
      cancel-label=${m.cancel}
      @str-confirm=${() => void this._delete()}
      @str-cancel=${() => {
        this._deleting = undefined;
      }}
    ></str-confirm-dialog>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-list-view': StrListView;
  }
}
