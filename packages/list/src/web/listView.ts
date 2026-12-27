/**
 * @stufftr/list - <str-list-view>
 *
 * Shows a list (`address`: `30003:<pubkey>:<d-tag>` or `10003:<pubkey>:`), or without it
 * the signed-in user's lists, with the title of each item. The owner can remove items
 * and delete sets (asked first, in a `<str-confirm-dialog>`).
 *
 * A place that several items name (its wiki page, its OpenStreetMap id, its Google id) shows once.
 *
 * Dispatches 'str-list-item-select' with { detail: { item, list, title, page? } } when an item is
 * clicked (the app decides what opening it means; a place without a page links to its map, unless
 * the app calls `preventDefault()`), and 'str-list-change' with
 * { detail: { list, deleted? } } after a list was published or deleted.
 */

import { StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/confirm-dialog';
import { formatAddress } from '@stufftr/core/nostr/address';
import { dTagOf } from '@stufftr/core/nostr/tags';
import { placeIdUrl } from '@stufftr/map';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { distinctItems } from '../core';
import { eventForItem, fetchItemInfo } from '../itemTitles';
import { deleteList, removeFromList } from '../lists';
import { listTitle, listTitles } from '../listTitles';
import { BOOKMARK_SET_KIND, type BookmarkList, type ListEvent, type ListItem } from '../types';
import { loadViewedLists } from '../viewLists';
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
  /** The items' wiki pages, which say which items are one place */
  @state() _pages: ListEvent[] = [];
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
    try {
      const { me, lists } = await loadViewedLists(this.address, { relays: this.relays });
      if (!current()) return;
      this._me = me;
      if (!lists) {
        this._error = this._m.noSigner;
        return;
      }
      this._lists = lists;
      const { titles, pages } = await fetchItemInfo(
        lists.flatMap((l) => l.items),
        { relays: this.relays }
      );
      if (!current()) return;
      this._titles = titles;
      this._pages = pages;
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
    const result = await removeFromList(list, item, { relays: this.relays, pages: this._pages });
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

  /** The address of the wiki page a place saved by its id has */
  _pageOf(item: ListItem): string | undefined {
    const page = item.tag === 'i' ? eventForItem(item, this._pages) : undefined;
    return page && formatAddress({ kind: page.kind, pubkey: page.pubkey, d: dTagOf(page) ?? '' });
  }

  _select(e: Event, list: BookmarkList, item: ListItem, title: string): void {
    const page = this._pageOf(item);
    const select = new CustomEvent('str-list-item-select', {
      detail: { item, list, title, ...(page ? { page } : {}) },
      bubbles: true,
      composed: true,
      cancelable: true,
    });
    if (!this.dispatchEvent(select)) e.preventDefault();
  }

  _renderTitle(list: BookmarkList, item: ListItem) {
    const title = this._titles.get(item.value) ?? this._m.unknownItem(item.value);
    const select = (e: Event) => this._select(e, list, item, title);
    // The place's own map page, never the link a stranger's list gives
    const url = item.tag === 'i' && !this._pageOf(item) ? placeIdUrl(item.value) : undefined;
    return url
      ? html`<a class="item-title" part="link" href=${url} target="_blank" rel="noopener noreferrer" @click=${select}>${title}</a>`
      : html`<button class="item-title" @click=${select}>${title}</button>`;
  }

  _renderList(list: BookmarkList) {
    const m = this._m;
    const own = list.pubkey === this._me;
    const items = distinctItems(list.items, this._pages);
    return html`
      <section class="list" part="card">
        <div class="list-header" part="header">
          <h3>${listTitles(this._lists ?? [], m).get(list.address) ?? listTitle(list, m)}</h3>
          <span class="count str-badge" part="badge">${m.itemCount(items.length)}</span>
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
                ${items.map(
                  (item) => html`<li>
                    ${this._renderTitle(list, item)}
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
                  </li>`
                )}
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
