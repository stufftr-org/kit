/**
 * <str-completing-textarea>: the composer's text field, with what attached plugins offer
 * while typing (`textareaCompletion`, e.g. `@name` mentions), and for emoji (`:thumbsup`). Typing after a trigger shows
 * what the plugin finds (`<str-search-list>` of `@stufftr/ui`); ↑/↓ choose, Enter or Tab inserts,
 * Esc closes.
 *
 * A picked mention shows by its name (`showAs`, e.g. `@Alice`) while the field's value keeps
 * what it inserts (`nostr:npub1…`); editing the name by hand leaves it as plain text. While the
 * caret is at a picked mention, a note says whom it names. While searching, and when nothing is
 * found, the list says so.
 *
 * Light DOM, so the composer's textarea styles apply. Finding and replacing the typed text
 * is core's `completionAt` / `applyCompletion`.
 */

import { debounced } from '@stufftr/core/helpers/debounced';
import {
  applyCompletion,
  type CompletionMatch,
  completionAt,
  mentionName,
  type ShownMention,
  showMentions,
  unshowMentions,
} from '@stufftr/core/helpers/textCompletion';
import type { PostField, TextCompletion } from '@stufftr/plugins/types';
import { StrElement } from '@stufftr/ui/web';
import '@stufftr/ui/web/search-list';
import type { SearchListPick, StrSearchList } from '@stufftr/ui/web/search-list';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { live } from 'lit/directives/live.js';
import { type CompletionMessages, DEFAULT_COMPLETION_MESSAGES } from './completionMessages';

/** A plugin's completions, for the field it's attached with */
export interface Completer {
  trigger: string;
  search: (query: string, field: PostField) => Promise<TextCompletion[]>;
  field: PostField;
  /** The list says nothing while searching or when nothing is found: the text may mean no search */
  quiet?: boolean;
}

/** Wait this long after typing before searching; shorter queries aren't searched */
const SEARCH_DELAY_MS = 300;
const MIN_QUERY = 2;

/** Numbers the text fields, for their ids (the list refers to its field) */
let fields = 0;

@customElement('str-completing-textarea')
export class StrCompletingTextarea extends StrElement {
  @property({ attribute: false }) value = '';
  /** Example input shown while empty */
  @property() placeholder = '';
  @property({ attribute: false }) completers: Completer[] = [];
  @property({ attribute: false }) onInput?: (value: string) => void;
  @property({ attribute: false }) onPaste?: (e: ClipboardEvent) => void;
  @property({ attribute: false }) onDrop?: (e: DragEvent) => void;
  @property({ attribute: false }) messages: Partial<CompletionMessages> = {};

  @state() _items: TextCompletion[] = [];
  /** What the list says when it has no items: searching for `_query`, or nothing found */
  @state() _status?: 'searching' | 'none';
  @state() _query = '';
  /** The picked mention the caret is at */
  @state() _at?: ShownMention;

  /** The mentions picked here, shown by name */
  _mentions: ShownMention[] = [];
  _match?: CompletionMatch;
  _searchSoon = debounced(
    (completer: Completer, query: string) => void this._search(completer, query),
    SEARCH_DELAY_MS
  );
  /** Counts searches, so an older, slower one doesn't replace a newer one's results */
  _searches = 0;
  /** The text field's id, e.g. the one a `<label for>` names; else one of its own */
  @property({ attribute: 'field-id' }) fieldId?: string;
  _ownId = `str-completing-${++fields}`;
  get _fieldId(): string {
    return this.fieldId || this._ownId;
  }

  override createRenderRoot() {
    return this;
  }

  get _m(): CompletionMessages {
    return { ...DEFAULT_COMPLETION_MESSAGES, ...this.messages };
  }

  get _textarea(): HTMLTextAreaElement | null {
    return this.querySelector('textarea');
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this._close();
  }

  _close(): void {
    this._searchSoon.cancel();
    this._searches++;
    this._match = undefined;
    this._items = [];
    this._status = undefined;
  }

  /** Notes the picked mention the caret is in or right after, if any */
  _caretMoved(): void {
    const textarea = this._textarea;
    if (!textarea) return;
    const caret = textarea.selectionStart ?? 0;
    const text = textarea.value;
    this._at = this._mentions.find((m) => {
      for (let at = text.indexOf(m.shown); at >= 0; at = text.indexOf(m.shown, at + 1)) {
        if (caret > at && caret <= at + m.shown.length) return true;
      }
      return false;
    });
  }

  /** The field's value behind what the textarea shows */
  _valueOf(shown: string): string {
    return unshowMentions(shown, this._mentions);
  }

  _onInput(e: Event): void {
    const textarea = e.target as HTMLTextAreaElement;
    this.onInput?.(this._valueOf(textarea.value));
    this._caretMoved();
    const caret = textarea.selectionStart ?? textarea.value.length;
    for (const completer of this.completers) {
      const match = completionAt(textarea.value, caret, completer.trigger);
      if (!match || match.query.length < MIN_QUERY) continue;
      // Typing after a name picked before: not a new one
      const from = textarea.value.slice(match.start);
      if (this._mentions.some((m) => from.startsWith(m.shown))) continue;
      this._match = match;
      this._query = match.query;
      this._status = completer.quiet ? undefined : 'searching';
      this._items = [];
      this._searchSoon(completer, match.query);
      return;
    }
    this._close();
  }

  async _search(completer: Completer, query: string): Promise<void> {
    const search = ++this._searches;
    const items = await completer.search(query, completer.field).catch(() => []);
    if (search !== this._searches) return;
    this._items = items.slice(0, 8);
    this._status = items.length || completer.quiet ? undefined : 'none';
  }

  _pick(item: TextCompletion): void {
    const textarea = this._textarea;
    if (!textarea || !this._match) return;
    const shown = item.showAs
      ? mentionName(item.showAs, item.insert, this._mentions, `${item.insert.slice(6, 16)}…`)
      : item.insert;
    if (item.showAs && !this._mentions.some((m) => m.shown === shown)) {
      this._mentions = [...this._mentions, { shown, insert: item.insert }];
    }
    const { text, caret } = applyCompletion(textarea.value, this._match, shown);
    this._close();
    textarea.value = text;
    textarea.setSelectionRange(caret, caret);
    textarea.focus();
    this.onInput?.(this._valueOf(text));
    this._caretMoved();
  }

  /** The list handles ↑/↓, Enter and Esc; Tab inserts too, and Esc closes the note */
  _onKeydown(e: KeyboardEvent): void {
    if (e.defaultPrevented) return;
    if (e.key === 'Escape' && this._status) {
      e.preventDefault();
      this._close();
    } else if (
      e.key === 'Tab' &&
      this.querySelector<StrSearchList>('str-search-list')?.pickActive()
    ) {
      e.preventDefault();
    }
  }

  _onPick(e: CustomEvent<SearchListPick>): void {
    const item = this._items[e.detail.index];
    if (item) this._pick(item);
  }

  /** In place of a missing picture, where others have one */
  _space() {
    return this._items.some((item) => item.image) ? html`<span class="no-image"></span>` : nothing;
  }

  /** A completion as the list's option: its picture, label and detail */
  _option(item: TextCompletion, index: number) {
    return {
      // A new search's options: the first is active again
      id: `${this._searches}:${index}`,
      label: item.label,
      content: html`${item.image ? html`<img src=${item.image} alt="" />` : this._space()}
        <span class="label">${item.label}</span>
        ${item.detail ? html`<span class="detail">${item.detail}</span>` : nothing}`,
    };
  }

  override render() {
    return html`
      <div class="completing">
        <textarea
          class="str-input"
          placeholder=${this.placeholder || nothing}
          .value=${live(showMentions(this.value, this._mentions))}
          @input=${this._onInput}
          @keydown=${this._onKeydown}
          @keyup=${() => this._caretMoved()}
          @click=${() => this._caretMoved()}
          @blur=${() => {
            this._close();
            this._at = undefined;
          }}
          @paste=${(e: ClipboardEvent) => this.onPaste?.(e)}
          @drop=${(e: DragEvent) => this.onDrop?.(e)}
          @dragover=${(e: DragEvent) => e.preventDefault()}
          id=${this._fieldId}
        ></textarea>
        <str-search-list
          class="completions"
          for=${this._fieldId}
          ?open=${this._items.length > 0}
          .items=${this._items.map((item, index) => this._option(item, index))}
          @str-search-list-pick=${this._onPick}
          @str-search-list-close=${() => this._close()}
        ></str-search-list>
        ${this._items.length > 0 ? nothing : this._renderNote()}
      </div>
    `;
  }

  /** Searching, nothing found, or whom the mention at the caret names */
  _renderNote() {
    const m = this._m;
    if (this._status) {
      const text =
        this._status === 'searching' ? m.completionSearching : m.completionNone(this._query);
      return html`<div class="completions note" role="status">${text}</div>`;
    }
    const at = this._at;
    if (!at) return nothing;
    const id = at.insert.replace(/^nostr:/, '');
    const key = id.length > 16 ? `${id.slice(0, 9)}…${id.slice(-4)}` : id;
    return html`<div class="completions note mention-note" role="status">
      ${m.mentionOf(at.shown, key)}
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-completing-textarea': StrCompletingTextarea;
  }
}
