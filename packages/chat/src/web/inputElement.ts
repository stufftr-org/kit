/**
 * <str-chat-input>: writes a message from the chat's form (`ChatForm`): text with mentions of the
 * chat's people, photos and files kept until Send, values of field plugins, and the reply or edit
 * it's for. Fires `chat-send` (`{ draft }`, or `{ text, files }`), `chat-text` (the draft text as
 * it changes) and `chat-cancel` (reply or edit given up). Parts: `input`, `button`, `hint`, `chip`,
 * `menu` (the people matching an `@`).
 *
 * Keys: while people match a name typed after `@` (`<str-search-list>`), ↑/↓ move through them,
 * Enter picks one and Escape closes the list; otherwise ↑/↓ move through the chat's messages
 * (`chat-nav`) and Enter sends.
 */

import { StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/dialog';
import '@stufftr/ui/web/menu-button';
import '@stufftr/ui/web/search-list';
import { encodeNpub } from '@stufftr/core/nostr/nip19';
import { fetchProfiles } from '@stufftr/signer';
import type { SearchListPick } from '@stufftr/ui/web/search-list';
import '@stufftr/plugin-markdown/web/wysiwyg';
import type { StrMarkdownWysiwyg } from '@stufftr/plugin-markdown/web/wysiwyg';
import { type MediaPluginConfig, maxFiles } from '@stufftr/plugin-media';
import { deferredFile } from '@stufftr/plugin-media/browser';
import { toPubkey } from '@stufftr/signer';
import { icon } from '@stufftr/ui/web';
import { html, nothing, type PropertyValues } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';
import { live } from 'lit/directives/live.js';
import { addStagedFiles, filesIn, onStagedFiles, stageFiles } from '../browser/stagedFiles';
import {
  type ChatField,
  type ChatForm,
  chatFormOf,
  DEFAULT_CHAT_PLUGINS,
  formParts,
  writesMarkdown,
} from '../chatForm';
import { type ChatMessages, DEFAULT_CHAT_MESSAGES } from '../chatMessages';
import { fieldMessage } from '../fieldMessages';
import { nameOf } from '../people';
import { inputStyles } from './chatStyles';
import { formatBar } from './formatBar';
import { attachMenu, fieldDialog, filesDialog, filesPanel, stagedFiles } from './inputParts';
import { loadPlugin } from './plugins';

/** The name being typed after an `@` at the cursor */
const typedName = (text: string): string | undefined => /(?:^|\s)@([^\s@]*)$/.exec(text)?.[1];

/** The text box's id: the list of matches refers to it */
const TEXT_ID = 'text';

/** Keys the list of matches handles while it shows */
const LIST_KEYS = new Set(['ArrowUp', 'ArrowDown', 'Enter', 'Escape']);

const hasKeyboard = (): boolean => matchMedia('(hover: hover)').matches;

const mentionsIn = (text = ''): string[] => text.match(/nostr:\S+/g) ?? [];

@customElement('str-chat-input')
export class StrChatInput extends StrElement {
  static override styles = [...strStyles, inputStyles];

  @property() text = '';
  /** Why the text box has something above it: the message replied to or edited */
  @property() context = '';
  @property({ attribute: false }) people: readonly string[] = [];
  /** Where its files wait (`filePlace`): another chat or thread has its own */
  @property({ attribute: false }) place = '';
  /** What can be written: the text box, files, values to attach */
  @property({ attribute: false }) form: ChatForm = chatFormOf(DEFAULT_CHAT_PLUGINS);
  /** `@` suggests the chat's people */
  @property({ type: Boolean }) mentions = true;
  /** The transport and how well it protects, shown under the text box */
  @property() security = '';
  @property({ attribute: 'security-hint' }) securityHint = '';
  @property({ type: Boolean }) uploading = false;
  /** True while keyboard navigation highlights a message above the input */
  @property({ type: Boolean }) navigating = false;
  /** Photos and files get a button of their own next to the + menu, not an item in it */
  @property({ type: Boolean, attribute: 'files-button' }) filesButton = false;
  @property({ attribute: false }) messages: ChatMessages = DEFAULT_CHAT_MESSAGES;

  /** The field whose input is open, and what was entered */
  @state() _field?: ChatField;
  @state() _value?: unknown;
  @state() _about = '';
  /** The format bar is open */
  @state() _formatting = false;
  /** Photos and files from the + menu: their dialog is open */
  @state() _filesOpen = false;
  /** A mention's name in the box; a new function once profiles came, so the box shows them */
  @state() _names = (uri: string): string | undefined => {
    const pubkey = toPubkey(uri);
    return pubkey ? `@${nameOf(pubkey)}` : undefined;
  };
  /** The media plugin has loaded: the photo and file panel can show */
  @state() _mediaReady = false;
  /** What went wrong keeping files (too large), shown under the text box until the next ones */
  @state() _fileError = '';
  /** Photos and files to send with the message (their local URLs, `deferFile`) */
  get _staged(): readonly string[] {
    return filesIn(this.place);
  }
  _stopFiles?: () => void;
  /** The text when Escape closed the list of matches: it stays closed until the text changes */
  @state() _dismissed?: string;
  /** The text box: formatted as it's typed when the text field writes Markdown, else plain */
  @query('.text') _box?: HTMLTextAreaElement | StrMarkdownWysiwyg;

  override connectedCallback(): void {
    super.connectedCallback();
    this._stopFiles = onStagedFiles((place) => {
      if (place === this.place) this.requestUpdate();
    });
  }

  override disconnectedCallback(): void {
    this._stopFiles?.();
    super.disconnectedCallback();
  }

  override updated(changed: PropertyValues<this>): void {
    if (changed.has('form') && formParts(this.form).files && !this._mediaReady) {
      void loadPlugin('media').then(() => {
        this._mediaReady = true;
      });
    }
    if (changed.has('context') && this.context) this._box?.focus();
    // People mentioned since: their names
    if (changed.has('text')) {
      const before = new Set(mentionsIn(changed.get('text') as string | undefined));
      if (mentionsIn(this.text).some((m) => !before.has(m))) void this._loadNames(this.text);
    }
  }

  _fire(name: string, detail?: unknown): void {
    this.dispatchEvent(new CustomEvent(name, { detail }));
  }

  _setText(text: string): void {
    if (this.navigating) this._fire('chat-nav', 'cancel');
    this.text = text;
    this._fire('chat-text', text);
  }

  /** The files waiting to be sent are these; the others are forgotten */
  _stage(urls: readonly string[]): void {
    stageFiles(this.place, urls);
  }

  _send(): void {
    const text = this.text.trim();
    const files = this._staged.flatMap((url) => deferredFile(url) ?? []);
    if (!text && files.length === 0) return;
    this._fire('chat-send', { text, files });
    this._stage([]);
    this._fileError = '';
  }

  _navKey(e: KeyboardEvent): boolean {
    const plain = !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey;
    if (plain && e.key === 'ArrowUp' && (this.navigating || !this.text.trim())) {
      this._fire('chat-nav', 'up');
      return true;
    }
    if (plain && e.key === 'ArrowDown' && this.navigating) {
      this._fire('chat-nav', 'down');
      return true;
    }
    if (e.key !== 'Escape') return false;
    if (this.navigating) this._fire('chat-nav', 'cancel');
    else if (this.context) this._fire('chat-cancel');
    else return false;
    return true;
  }

  _onKey(e: KeyboardEvent): void {
    if (e.isComposing || e.defaultPrevented || !hasKeyboard()) return;
    // The list of matches has them (it may see them after this handler)
    if (LIST_KEYS.has(e.key) && this._found().length > 0) return;
    if (this._navKey(e)) {
      e.preventDefault();
      return;
    }
    if (e.key !== 'Enter' || e.shiftKey) return;
    e.preventDefault();
    if (this.navigating) this._fire('chat-nav', 'enter');
    else this._send();
  }

  /** Photos and files chosen, dropped or pasted wait with the message, shrunk to the user's quality */
  async _keep(files: readonly File[]): Promise<void> {
    const field = formParts(this.form).files;
    if (!field || files.length === 0) return;
    const config = field.input as MediaPluginConfig | undefined;
    const { tooLarge } = await addStagedFiles(this.place, files, config, maxFiles(field));
    this._fileError = tooLarge.length > 0 ? this.messages.tooLarge(tooLarge) : '';
  }

  /** Whether photos and files can go with a message here */
  get takesFiles(): boolean {
    return !!formParts(this.form).files;
  }

  _onPaste(e: ClipboardEvent): void {
    const pasted = [...(e.clipboardData?.files ?? [])];
    if (!this.takesFiles || pasted.length === 0) return;
    e.preventDefault();
    void this._keep(pasted);
  }

  async _openField(field: ChatField): Promise<void> {
    // First its plugin: it knows the value's type
    await loadPlugin(field.uiPlugin);
    this._value = undefined;
    this._about = '';
    this._field = field;
  }

  _sendField(field: ChatField, label: string): void {
    const draft = fieldMessage(field.uiPlugin, this._value, this._about.trim() || label);
    this._field = undefined;
    this._fire('chat-send', { draft });
  }

  /** Loads the names of the people the text mentions, then shows them */
  async _loadNames(text: string): Promise<void> {
    const mentioned = [...text.matchAll(/nostr:((?:npub1|nprofile1)[a-z0-9]+)/g)].flatMap(
      (m) => toPubkey(m[1] ?? '') ?? []
    );
    if (mentioned.length === 0 || (await fetchProfiles(mentioned)).size === 0) return;
    const names = this._names;
    this._names = (uri) => names(uri);
  }

  _mention(pubkey: string, typed: string): void {
    const start = this.text.slice(0, this.text.length - typed.length - 1);
    this._setText(`${start}nostr:${encodeNpub(pubkey) ?? pubkey} `);
    this._box?.focus();
  }

  /** The people whose names match the one typed after `@`, while the list of them shows */
  _found(): readonly string[] {
    const typed = this.mentions ? typedName(this.text) : undefined;
    if (typed === undefined || this.text === this._dismissed) return [];
    return this.people
      .filter((p) => nameOf(p).toLowerCase().includes(typed.toLowerCase()))
      .slice(0, 6);
  }

  _onPick(e: CustomEvent<SearchListPick>): void {
    const typed = typedName(this.text);
    if (typed !== undefined) this._mention(e.detail.item.id, typed);
  }

  _matches() {
    const found = this._found();
    return html`<str-search-list
      class="matches"
      part="menu"
      for=${TEXT_ID}
      ?open=${found.length > 0}
      .items=${found.map((p) => ({ id: p, label: `@${nameOf(p)}` }))}
      @str-search-list-pick=${this._onPick}
      @str-search-list-close=${() => {
        this._dismissed = this.text;
      }}
    ></str-search-list>`;
  }

  _textBox() {
    const m = this.messages;
    const onInput = (e: Event) => this._setText((e.target as HTMLTextAreaElement).value);
    const onKey = (e: KeyboardEvent) => this._onKey(e);
    const onPaste = (e: ClipboardEvent) => this._onPaste(e);
    return writesMarkdown(this.form)
      ? html`<str-markdown-wysiwyg
          id=${TEXT_ID}
          class="text"
          exportparts="input"
          .placeholder=${m.placeholder}
          .value=${live(this.text)}
          .names=${this._names}
          @input=${onInput}
          @keydown=${onKey}
          @paste=${onPaste}
        ></str-markdown-wysiwyg>`
      : html`<textarea
          id=${TEXT_ID}
          class="text str-input"
          part="input"
          rows="1"
          aria-label=${m.placeholder}
          placeholder=${m.placeholder}
          .value=${live(this.text)}
          .names=${this._names}
          @input=${onInput}
          @keydown=${onKey}
          @paste=${onPaste}
        ></textarea>`;
  }

  override render() {
    const m = this.messages;
    return html`${
      this.context
        ? html`<div class="context">
            <span>${this.context}</span>
            <button
              type="button"
              class="str-button str-text str-small"
              part="button"
              @click=${() => this._fire('chat-cancel')}
            >
              ${m.cancel}
            </button>
          </div>`
        : nothing
    }
      ${this._matches()}
      ${
        this._formatting
          ? formatBar(
              m,
              (f) => (this._box as StrMarkdownWysiwyg | undefined)?.format(f),
              () => {
                this._formatting = false;
              }
            )
          : nothing
      }
      ${stagedFiles(this)}
      <div class="line">
        ${attachMenu(this)} ${filesPanel(this)}
        ${this._textBox()}
        <button
          type="button"
          class="send str-icon-button str-filled"
          part="button primary"
          aria-label=${m.send}
          title=${m.send}
          ?disabled=${!this.text.trim() && this._staged.length === 0}
          @click=${() => this._send()}
        >
          ${icon('send')}
        </button>
      </div>
      <div class="security" part="hint" title=${this.securityHint}>
        ${this._fileError || (this.uploading ? m.uploading : this.security)}
      </div>
      ${fieldDialog(this)} ${filesDialog(this)}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-chat-input': StrChatInput;
  }
}
