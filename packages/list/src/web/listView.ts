/**
 * @stufftr/list - <str-list-view>
 *
 * Shows a list (`address`: `30003:<pubkey>:<d-tag>` or `10003:<pubkey>:`), or without it
 * the signed-in user's lists (of `types`), with the title of each item; a list on a list opens under
 * it. The owner can add and
 * remove items, rename sets and delete them (asked first, in a `<str-confirm-dialog>`), and with
 * `create` make new ones: of people, events, calendars, places, or bookmarks (#1038).
 *
 * Something that several items name (a place's wiki page, its OpenStreetMap id) shows once. What an
 * id is called and which page it opens come from the field plugin that knows it (`ids`).
 *
 * Dispatches 'str-list-item-select' with { detail: { item, list, title, page? } } when an item is
 * clicked (the app decides what opening it means; an id without a wiki page opens its own page, unless
 * the app calls `preventDefault()`), and 'str-list-change' with
 * { detail: { list, deleted? } } after a list was published or deleted.
 */

import { strExportParts } from '@stufftr/ui';
import { StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/confirm-dialog';
import { formatAddress } from '@stufftr/core/nostr/address';
import { dTagOf } from '@stufftr/core/nostr/tags';
import { knownPublicKey, onKnownPublicKeyChange } from '@stufftr/signer';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { distinctItems, hasItem, itemFor } from '../core';
import { isOutside } from '../itemPages';
import { eventForItem, fetchItemInfo } from '../itemTitles';
import { addItemsToList, createList, deleteList, removeFromList, renameList } from '../lists';
import { listTitle, listTitles } from '../listTitles';
import {
  createdTypes,
  isList,
  LIST_TYPE_NAMES,
  LIST_TYPES,
  type ListTypeName,
  typeOfList,
} from '../listTypes';
import type { BookmarkList, ListEvent, ListItem } from '../types';
import { loadViewedLists } from '../viewLists';
import { addForm, createForm, lineForm, loadFieldSearch } from './listEdit';
import { DEFAULT_LIST_MESSAGES, type ListMessages } from './listMessages';
import { listStyles } from './styles';

@customElement('str-list-view')
export class StrListView extends StrElement {
  static override styles = [...strStyles, listStyles];

  /** The list to show; empty: the signed-in user's lists */
  @property() address = '';
  /** What the user's own list at `address` is called while it isn't made yet */
  @property() label = '';
  /** Relays besides the list owner's own */
  @property({ type: Array }) relays?: string[];
  /** Which of the user's lists; default bookmarks, calendars and venues, with `create` all */
  @property({ type: Array }) types?: ListTypeName[];
  /**
   * New lists: `standard`, only of the kinds NIP-51 has (people, events, bookmarks), or `all`, also
   * those only apps of this kit understand (calendars, places)
   */
  @property() create?: 'standard' | 'all';
  @property({ type: Object }) messages: Partial<ListMessages> = {};

  @state() _lists: BookmarkList[] | null = null;
  @state() _titles = new Map<string, string>();
  /** The items' wiki pages, which say which items are one thing */
  @state() _pages: ListEvent[] = [];
  /** Pages of items saved by an id, by item value */
  @state() _urls = new Map<string, string>();
  @state() _me = '';
  @state() _busy = false;
  @state() _error = '';
  /** The list the user is asked to delete */
  @state() _deleting?: BookmarkList;

  /** The list being added to or renamed, by address */
  @state() _editing?: { address: string; what: 'items' | 'title' };
  @state() _newType?: ListTypeName;
  /** All of the user's lists, loaded when one is added to */
  @state() _mine: BookmarkList[] = [];
  /** The lists on lists that are open, as `<list> <item>` */
  @state() _opened: ReadonlySet<string> = new Set();

  _stopKnown?: () => void;

  override connectedCallback(): void {
    super.connectedCallback();
    // Whose list it is shows once the reader is known: their own can be changed
    this._stopKnown = onKnownPublicKeyChange(() => {
      if (this.address && this._lists && this._me !== (knownPublicKey() ?? '')) void this._load();
    });
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this._stopKnown?.();
  }

  get _created(): ListTypeName[] {
    return this.address ? [] : createdTypes(this.create, this.types);
  }

  get _m(): ListMessages {
    return { ...DEFAULT_LIST_MESSAGES, ...this.messages };
  }

  override updated(changed: Map<string, unknown>): void {
    if (['address', 'relays', 'types', 'create'].some((key) => changed.has(key))) void this._load();
  }

  _loads = 0;

  async _load(): Promise<void> {
    const load = ++this._loads;
    // An answer for an address or relays given before isn't shown (#705 review)
    const current = () => load === this._loads;
    this._lists = null;
    this._error = '';
    try {
      const types = this.types ?? (this.create ? LIST_TYPE_NAMES : undefined);
      const { me, lists } = await loadViewedLists(
        this.address,
        { relays: this.relays },
        types,
        this.label || undefined
      );
      if (!current()) return;
      this._me = me;
      if (!lists) {
        this._error = this._m.noSigner;
        return;
      }
      this._lists = lists;
      await this._loadInfo(
        lists.flatMap((l) => l.items),
        current
      );
    } catch (error) {
      if (current())
        this._error = this._m.failed(error instanceof Error ? error.message : String(error));
    }
  }

  /** What `items` are called, beside those known already */
  async _loadInfo(items: ListItem[], current: () => boolean): Promise<void> {
    const { titles, urls, pages } = await fetchItemInfo(items, { relays: this.relays });
    if (!current()) return;
    this._titles = new Map([...this._titles, ...titles]);
    this._urls = new Map([...this._urls, ...urls]);
    this._pages = [...this._pages, ...pages];
  }

  _keep(list: BookmarkList, deleted = false): void {
    this._lists = (this._lists ?? []).flatMap((l) =>
      l.address !== list.address ? [l] : deleted ? [] : [list]
    );
  }

  _changed(list: BookmarkList, deleted = false): void {
    if (this._lists?.some((l) => l.address === list.address)) this._keep(list, deleted);
    else this._lists = [...(this._lists ?? []), list];
    this.dispatchEvent(
      new CustomEvent('str-list-change', {
        detail: deleted ? { list, deleted } : { list },
        bubbles: true,
        composed: true,
      })
    );
  }

  async _remove(list: BookmarkList, item: ListItem): Promise<void> {
    await this._publish(removeFromList(list, item, this._options));
  }

  get _options() {
    return { relays: this.relays, pages: this._pages };
  }

  /** Waits for a change to be published; whether it was */
  async _publish(change: ReturnType<typeof renameList>): Promise<boolean> {
    this._busy = true;
    this._error = '';
    const result = await change;
    this._busy = false;
    if (result.success) this._changed(result.data);
    else this._error = this._m.failed(result.error.message);
    return result.success;
  }

  async _add(list: BookmarkList, items: ListItem[]): Promise<void> {
    const load = this._loads;
    if (!(await this._publish(addItemsToList(list, items, this._options)))) return;
    await this._loadInfo(items, () => load === this._loads).catch(() => undefined);
  }

  async _rename(list: BookmarkList, title: string): Promise<void> {
    if (await this._publish(renameList(list, title, this._options))) this._editing = undefined;
  }

  /** A new list, open for adding to it at once */
  async _create(type: ListTypeName, title: string): Promise<void> {
    const { listKind, type: dTagType } = LIST_TYPES[type];
    const before = new Set(this._lists?.map(({ address }) => address));
    const params = { title, ...(dTagType ? { type: dTagType } : {}) };
    if (!(await this._publish(createList(params, { ...this._options, listKind })))) return;
    const made = this._lists?.find(({ address }) => !before.has(address));
    if (made) this._edit(made, 'items');
  }

  _edit(list: BookmarkList, what: 'items' | 'title'): void {
    this._error = '';
    this._editing = { address: list.address, what };
    if (what === 'items') {
      void loadFieldSearch(typeOfList(list))
        .catch(() => undefined)
        .then(() => this.requestUpdate());
      void loadViewedLists(undefined, { relays: this.relays }, LIST_TYPE_NAMES)
        .then(({ lists = [] }) => {
          this._mine = lists;
        })
        .catch(() => undefined);
    }
  }

  /** The user's lists that can go on `list`: not itself, those on it, or one it is on */
  _addable(list: BookmarkList): Map<string, string> {
    const known = new Map([...this._mine, ...(this._lists ?? [])].map((l) => [l.address, l]));
    const others = [...known.values()].filter(
      (l) =>
        l.address !== list.address &&
        l.pubkey === this._me &&
        l.createdAt > 0 &&
        !hasItem(list, itemFor(l.address)) &&
        !hasItem(l, itemFor(list.address))
    );
    return listTitles(others, this._m);
  }

  /** A list on `list`, opened under it; its own changes show where it is on this page too */
  _renderNested(list: BookmarkList, item: ListItem) {
    const key = `${list.address} ${item.value}`;
    const open = this._opened.has(key);
    const toggle = () => {
      this._opened = new Set(
        open ? [...this._opened].filter((k) => k !== key) : [...this._opened, key]
      );
    };
    return html`<button class="str-button str-text str-small" part="button" aria-expanded=${String(open)} @click=${toggle}>
        ${open ? this._m.closeList : this._m.openList}
      </button>
      ${
        open
          ? html`<str-list-view
              class="nested"
              exportparts=${strExportParts}
              .address=${item.value}
              .relays=${this.relays}
              .messages=${this.messages}
              @str-list-change=${(e: CustomEvent<{ list: BookmarkList; deleted?: boolean }>) =>
                this._keep(e.detail.list, e.detail.deleted)}
            ></str-list-view>`
          : nothing
      }`;
  }

  _isEditing(list: BookmarkList, what: 'items' | 'title'): boolean {
    return this._editing?.address === list.address && this._editing.what === what;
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

  /** The address of the wiki page of something saved by its id */
  _pageOf(item: ListItem): string | undefined {
    const page = isOutside(item) ? eventForItem(item, this._pages) : undefined;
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
    const title =
      this._titles.get(item.value) ??
      (item.tag === 't' ? `#${item.value}` : this._m.unknownItem(item.value));
    const select = (e: Event) => this._select(e, list, item, title);
    // The plugin's link, never the one a stranger's list gives
    const url = this._urls.get(item.value);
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
            own && list.dTag && list.createdAt > 0
              ? html`<button class="str-button str-text str-small" part="button" ?disabled=${this._busy} @click=${() => this._edit(list, 'title')}>${m.rename}</button>
                <button class="str-button str-text str-small str-danger" part="button" ?disabled=${this._busy} @click=${() => {
                  this._deleting = list;
                }}>
                  ${m.deleteList}
                </button>`
              : nothing
          }
        </div>
        ${
          own && this._isEditing(list, 'title')
            ? lineForm({
                label: m.rename,
                submit: m.saveTitle,
                value: listTitle(list, m),
                busy: this._busy,
                onText: (title) => {
                  void this._rename(list, title);
                  return false;
                },
                onCancel: () => {
                  this._editing = undefined;
                },
                cancel: m.cancel,
              })
            : nothing
        }
        ${list.description ? html`<p class="list-description">${list.description}</p>` : nothing}
        ${
          list.items.length === 0
            ? html`<div class="str-hint">${m.emptyList}</div>`
            : html`<ul>
                ${items.map(
                  (item) => html`<li>
                    ${this._renderTitle(list, item)}
                    ${isList(item) ? this._renderNested(list, item) : nothing}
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
        ${own ? this._renderAdd(list) : nothing}
      </section>
    `;
  }

  _renderAdd(list: BookmarkList) {
    const m = this._m;
    if (!this._isEditing(list, 'items'))
      return html`<button class="str-button str-text str-small" part="button" @click=${() => this._edit(list, 'items')}>${m.addItems}</button>`;
    return addForm({
      type: typeOfList(list),
      busy: this._busy,
      m,
      lists: this._addable(list),
      onItems: (items) => void this._add(list, items),
      onUnknown: () => {
        this._error = m.notForList;
      },
      onClose: () => {
        this._editing = undefined;
      },
    });
  }

  _renderCreate() {
    const types = this._created;
    const [first] = types;
    if (!first || !this._me) return nothing;
    const type = this._newType && types.includes(this._newType) ? this._newType : first;
    return createForm({
      types,
      type,
      busy: this._busy,
      m: this._m,
      onType: (chosen) => {
        this._newType = chosen;
      },
      onTitle: (title) => void this._create(type, title),
    });
  }

  override render() {
    const m = this._m;
    if (this._error && !this._lists)
      return html`<div class="str-message str-error" part="error">${this._error}</div>`;
    if (!this._lists) return html`<div class="str-hint">${m.loading}</div>`;
    // The bookmarks list is always there; with nothing in it and no sets, say so instead
    const shown = this._lists.filter(
      (l) => l.items.length > 0 || l.createdAt > 0 || (this.address !== '' && l.pubkey === this._me)
    );
    return html`
      ${this._error ? html`<div class="str-message str-error" part="error">${this._error}</div>` : nothing}
      ${shown.length === 0 ? html`<div class="str-hint">${m.noLists}</div>` : shown.map((l) => this._renderList(l))}
      ${this._renderCreate()}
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
