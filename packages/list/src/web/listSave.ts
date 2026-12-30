/**
 * @stufftr/list - <str-list-save>
 *
 * A Save button for one thing (`target`: an `a` address such as a wiki entity, an event id, or an
 * `i` value such as a place without a page, `osm:node:1`): it opens the signed-in user's lists, to add
 * it to or remove it from each, or to start a new list with it. Lists load when it's first opened, since feeds show many.
 *
 * With `manifest` (the one the target was made with), its lists (`lists`) come first,
 * also those the user hasn't got yet: ticking one creates it.
 *
 * `panel`: the lists alone, without the button, for a place that opens them itself (a dialog).
 *
 * Dispatches 'str-list-change' with { detail: { list } } after a list was published.
 */

import type { DisplayableEvent } from '@stufftr/core/nostr/event';
import type { ThingId } from '@stufftr/manifest/things';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/popover-panel';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { hasItem, itemFor, itemForEvent, listWithTitle, manifestListPresets } from '../core';
import { fetchItemPages, isOutside } from '../itemPages';
import { addToList, createList, removeFromList } from '../lists';
import { listTitle, listTitles } from '../listTitles';
import { loadMyLists, type MyListsState, NOT_LOADED, shownLists } from '../myLists';
import { BOOKMARK_LISTS, type BookmarkList, type ListEvent, type ListKind } from '../types';
import { DEFAULT_LIST_MESSAGES, type ListMessages } from './listMessages';
import { renderLoadState } from './loadState';
import { listStyles } from './styles';

@customElement('str-list-save')
export class StrListSave extends StrElement {
  static override styles = [...strStyles, listStyles];

  /** What to save: an `a` address (`30818:<pubkey>:<d-tag>`), an event id or an `i` value */
  @property() target = '';
  /** The post to save, instead of `target`: by its address, else its id */
  @property({ attribute: false }) event?: DisplayableEvent;
  /** Shows the lists at once, without the button */
  @property({ type: Boolean }) panel = false;
  /** Relay hint saved with the item */
  @property() relay?: string;
  /** The page about an `i` value, saved with it */
  @property() url?: string;
  /** Its other ids, for an `i` value, saved with it */
  @property({ attribute: false }) others?: readonly ThingId[];
  /** Relays besides the user's own */
  @property({ type: Array }) relays?: string[];
  /** The manifest the target was made with: its lists (`lists`) come first */
  @property({ attribute: false }) manifest?: NostrPostManifest;
  @property({ type: Object }) messages: Partial<ListMessages> = {};
  /** Which lists: bookmarks (default) or e.g. calendars (`CALENDAR_LISTS`) */
  @property({ attribute: false }) listKind: ListKind = BOOKMARK_LISTS;

  @state() _open = false;
  @state() _my: MyListsState = NOT_LOADED;
  /** Address of the list being published, or 'new' */
  @state() _busy = '';
  @state() _error = '';
  @state() _newTitle = '';
  /** The target's wiki pages: something saved by another id, or by its page, is saved too */
  @state() _pages: ListEvent[] = [];

  get _m(): ListMessages {
    return { ...DEFAULT_LIST_MESSAGES, ...this.messages };
  }

  get _item() {
    const item = itemFor(this.target, undefined, this.others);
    if (item.tag === 'i') return { ...item, url: this.url ?? item.url };
    if (isOutside(item)) return item;
    return { ...item, relay: this.relay };
  }

  _has(list: BookmarkList): boolean {
    return hasItem(list, this._item, this._pages);
  }

  get _lists(): BookmarkList[] {
    // A manifest's `lists` are bookmark sets
    const presets = this.listKind === BOOKMARK_LISTS ? manifestListPresets(this.manifest) : [];
    return shownLists(this._my, presets, this.listKind);
  }

  override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('event') && this.event) this.target = itemForEvent(this.event)?.value ?? '';
  }

  override updated(changed: Map<string, unknown>): void {
    // Another target: whether it's saved is unknown until the lists are checked again
    if (changed.has('target') && changed.get('target') !== undefined) {
      this._loads++;
      this._my = NOT_LOADED;
      this._pages = [];
      if (this._open) void this._load();
    }
    if (this.panel && this.target && !this._open) void this._toggleOpen();
  }

  async _toggleOpen(): Promise<void> {
    this._open = !this._open;
    if (this._open && !this._my.lists && !this._my.waitingForSigner) await this._load();
  }

  /** Counts loads, so one replaced by a newer load (a retry, another target) is ignored */
  _loads = 0;

  _load(): Promise<void> {
    const load = ++this._loads;
    void fetchItemPages([this._item], this.relays).then((pages) => {
      if (load === this._loads) this._pages = pages;
    });
    return loadMyLists(
      this.relays,
      this._m,
      (patch) => {
        if (load === this._loads) this._my = { ...this._my, ...patch };
      },
      undefined,
      this.listKind
    );
  }

  _published(list: BookmarkList): void {
    const lists = this._my.lists ?? [];
    this._my = {
      ...this._my,
      lists: lists.some((l) => l.address === list.address)
        ? lists.map((l) => (l.address === list.address ? list : l))
        : [...lists, list],
    };
    this.dispatchEvent(
      new CustomEvent('str-list-change', { detail: { list }, bubbles: true, composed: true })
    );
  }

  async _toggle(list: BookmarkList): Promise<void> {
    this._busy = list.address;
    this._error = '';
    const options = { relays: this.relays, listKind: this.listKind, pages: this._pages };
    const result = this._has(list)
      ? await removeFromList(list, this._item, options)
      : await addToList(list, this._item, options);
    this._busy = '';
    if (result.success) this._published(result.data);
    else this._error = this._m.failed(result.error.message);
  }

  async _create(e: Event): Promise<void> {
    e.preventDefault();
    const title = this._newTitle.trim();
    if (!title) return;
    // A list with that title already: save to it instead of making a second one
    const existing = listWithTitle(this._lists, title, (l) => listTitle(l, this._m));
    if (existing) {
      this._newTitle = '';
      if (!this._has(existing)) await this._toggle(existing);
      return;
    }
    this._busy = 'new';
    this._error = '';
    const result = await createList(
      { title, items: [this._item] },
      { relays: this.relays, listKind: this.listKind, pages: this._pages }
    );
    this._busy = '';
    if (result.success) {
      this._newTitle = '';
      this._published(result.data);
    } else {
      this._error = this._m.failed(result.error.message);
    }
  }

  _renderPanel() {
    const m = this._m;
    return html`
      <str-popover-panel
        class="panel str-menu"
        part="menu"
        role="dialog"
        aria-label=${m.save}
        anchor="save"
        open
      >
        ${this._renderLists()}
        <div class="actions">
          <button type="button" class="str-button str-small" part="button" @click=${this._toggleOpen}>${m.close}</button>
        </div>
      </str-popover-panel>
    `;
  }

  _renderLists() {
    const m = this._m;
    const lists = this._lists;
    const titles = listTitles(lists, m);
    return html`
        ${this._error ? html`<div class="str-message str-error" part="error">${this._error}</div>` : nothing}
        ${lists.map(
          (list) => html`
            <label class="list-option">
              <input
                type="checkbox"
                .checked=${this._has(list)}
                ?disabled=${this._busy !== '' || !this._my.lists}
                @change=${() => this._toggle(list)}
              />
              <span>${titles.get(list.address)}</span>
              <span class="count str-badge" part="badge">${m.itemCount(list.items.length)}</span>
            </label>
          `
        )}
        ${renderLoadState(this._my, m, () => void this._load())}
        ${
          this._my.lists
            ? html`<form class="new-list str-toolbar" @submit=${this._create}>
                <input
                  class="str-input"
                  part="input"
                  .value=${this._newTitle}
                  placeholder=${m.newListPlaceholder}
                  aria-label=${m.newListPlaceholder}
                  @input=${(e: Event) => {
                    this._newTitle = (e.target as HTMLInputElement).value;
                  }}
                />
                <button type="submit" class="str-button str-small" part="button" ?disabled=${this._busy !== '' || !this._newTitle.trim()}>
                  ${this._busy === 'new' ? m.creating : m.createList}
                </button>
              </form>`
            : nothing
        }
    `;
  }

  override render() {
    if (!this.target) return nothing;
    if (this.panel) return this._renderLists();
    const saved = (this._my.lists ?? []).some((list) => this._has(list));
    return html`
      <button
        type="button"
        id="save"
        class="save-btn str-button str-small"
        part="button"
        aria-pressed=${saved ? 'true' : 'false'}
        aria-expanded=${this._open ? 'true' : 'false'}
        @click=${this._toggleOpen}
      >
        ${saved ? `★ ${this._m.saved}` : `☆ ${this._m.save}`}
      </button>
      ${this._open ? this._renderPanel() : nothing}
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-list-save': StrListSave;
  }
}
