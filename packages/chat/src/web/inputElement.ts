/**
 * <str-chat-input>: writes a message from the chat's form (`ChatForm`): text with mentions of the
 * chat's people, emoji (a picker, and `:thumbsup`), photos and files kept until Send, values of field plugins, and the reply or edit
 * it's for. Fires `chat-send` (`{ draft }`, or `{ text, files }`), `chat-text` (the draft text as
 * it changes) and `chat-cancel` (reply or edit given up). Parts: `input`, `button`, `hint`, `chip`,
 * `menu` (the people matching an `@`, the emoji matching a `:`).
 *
 * Keys: while people or emoji match what is typed after `@` or `:` (`<str-search-list>`), ↑/↓ move through them,
 * Enter picks one and Escape closes the list; otherwise ↑/↓ move through the chat's messages
 * (`chat-nav`) and Enter sends.
 */

import { StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/dialog';
import '@stufftr/ui/web/menu-button';
import '@stufftr/ui/web/search-list';
import type { CustomEmoji } from '@stufftr/core/nostr/customEmoji';
import { encodeNpub } from '@stufftr/core/nostr/nip19';
import { fetchProfiles } from '@stufftr/signer';
import { type FoundEmoji, findEmoji, typedShortcode } from '@stufftr/ui/emoji';
import '@stufftr/ui/web/emoji-button';
import type { EmojiPick } from '@stufftr/ui/web/emoji-picker';
import type { SearchListItem, SearchListPick } from '@stufftr/ui/web/search-list';
import '@stufftr/plugin-markdown/web/wysiwyg';
import type { StrMarkdownWysiwyg } from '@stufftr/plugin-markdown/web/wysiwyg';
import { toPubkey } from '@stufftr/signer';
import { icon } from '@stufftr/ui/web';
import { html, nothing, type PropertyValues } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';
import { live } from 'lit/directives/live.js';
import { filesToSend, isHere } from '../browser/draftFiles';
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
import type { DraftFile } from '../settings';
import { inputStyles } from './chatStyles';
import { formatBar } from './formatBar';
import {
  askDialog,
  attachMenu,
  fieldDialog,
  filesDialog,
  filesPanel,
  stagedFiles,
} from './inputParts';
import { emojiPicture } from './messageBody';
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
  /** The draft's photos and files, sent with the text (`loadDraftFiles`) */
  @property({ attribute: false }) files: readonly DraftFile[] = [];
  /** Said under the text box, e.g. that a file is too large */
  @property() problem = '';
  /** What can be written: the text box, files, values to attach */
  @property({ attribute: false }) form: ChatForm = chatFormOf(DEFAULT_CHAT_PLUGINS);
  /** `@` suggests the chat's people */
  @property({ type: Boolean }) mentions = true;
  /** The transport and how well it protects, shown under the text box */
  @property() security = '';
  @property({ attribute: 'security-hint' }) securityHint = '';
  @property({ type: Boolean }) uploading = false;
  /** Picked files are being shrunk and saved with the draft */
  @property({ type: Boolean }) adding = false;
  /** True while keyboard navigation highlights a message above the input */
  @property({ type: Boolean }) navigating = false;
  /** Photos and files get a button of their own next to the + menu, not an item in it */
  @property({ type: Boolean, attribute: 'files-button' }) filesButton = false;
  /** The + menu has a question answered by emoji (`<str-chat-ask>`) */
  @property({ type: Boolean }) questions = false;
  /** The + menu has a question answered by a form (`<str-chat-ask-form>`) */
  @property({ type: Boolean }) forms = false;
  /** The user's own emoji, offered with the others (NIP-30) */
  @property({ attribute: false }) customEmoji: readonly CustomEmoji[] = [];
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
  /** The dialog for a question is open: one with choices, or one with a form */
  @state() _asking?: 'choices' | 'form';
  /** The media plugin has loaded: the photo and file panel can show */
  @state() _mediaReady = false;
  /** The emoji matching the `:shortcode` being typed */
  @state() _emoji: readonly FoundEmoji[] = [];
  /** The text when Escape closed the list of matches: it stays closed until the text changes */
  @state() _dismissed?: string;
  /** The text box: formatted as it's typed when the text field writes Markdown, else plain */
  @query('.text') _box?: HTMLTextAreaElement | StrMarkdownWysiwyg;

  override updated(changed: PropertyValues<this>): void {
    if (changed.has('form') && formParts(this.form).files && !this._mediaReady) {
      void loadPlugin('media').then(() => {
        this._mediaReady = true;
      });
    }
    if (changed.has('context') && this.context) this._box?.focus();
    // People mentioned since: their names
    if (changed.has('text')) {
      void this._findEmoji(this.text);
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

  /** The draft's files that are on the user's other device: it isn't sent without them */
  get _elsewhere(): readonly DraftFile[] {
    return this.files.filter((file) => !isHere(file));
  }

  get _canSend(): boolean {
    if (this.uploading || this.adding || this._elsewhere.length > 0) return false;
    return this.text.trim() !== '' || this.files.length > 0;
  }

  _send(): void {
    const text = this.text.trim();
    if (!this._canSend) return;
    this._fire('chat-send', { text, files: filesToSend(this.files) });
  }

  _problem(): string {
    const [missing] = this._elsewhere;
    return missing ? this.messages.fileElsewhere(missing.name) : this.problem;
  }

  /** What goes on with the files, else how private the chat is */
  _progress(): string {
    if (this.adding) return this.messages.addingFiles;
    return this.uploading ? this.messages.uploading : this.security;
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
    if (LIST_KEYS.has(e.key) && this._listed().length > 0) return;
    if (this._navKey(e)) {
      e.preventDefault();
      return;
    }
    if (e.key !== 'Enter' || e.shiftKey) return;
    e.preventDefault();
    if (this.navigating) this._fire('chat-nav', 'enter');
    else this._send();
  }

  /** Photos and files chosen, dropped or pasted: for the draft */
  _keep(files: readonly File[]): void {
    if (this.takesFiles && files.length > 0) this._fire('chat-files-add', files);
  }

  /** Whether photos and files can go with a message here */
  get takesFiles(): boolean {
    return !!formParts(this.form).files;
  }

  _onPaste(e: ClipboardEvent): void {
    const pasted = [...(e.clipboardData?.files ?? [])];
    if (!this.takesFiles || pasted.length === 0) return;
    e.preventDefault();
    this._keep(pasted);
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

  override focus(): void {
    this._box?.focus();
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

  /** The emoji for the shortcode at the text's end; an older search's results don't count */
  async _findEmoji(text: string): Promise<void> {
    const typed = typedShortcode(text);
    const found = typed ? await findEmoji(typed, 6, this.customEmoji).catch(() => []) : [];
    if (this.text === text && (found.length > 0 || this._emoji.length > 0)) this._emoji = found;
  }

  /** What the list shows: people, or emoji */
  _listed(): SearchListItem[] {
    const people = this._found().map((p) => ({ id: p, label: `@${nameOf(p)}` }));
    if (people.length > 0 || this.text === this._dismissed || !typedShortcode(this.text)) {
      return people;
    }
    return this._emoji.map(({ emoji, shortcode, image }) => ({
      id: emoji,
      label: image ? emoji : `${emoji} :${shortcode}:`,
      ...(image ? { content: html`${emojiPicture(emoji, image)} ${emoji}` } : {}),
    }));
  }

  /** Puts an emoji where the caret is, or was */
  _insert(emoji: string): void {
    const box = this._box;
    if (!box) return;
    if (box instanceof HTMLTextAreaElement) {
      box.setRangeText(emoji, box.selectionStart, box.selectionEnd, 'end');
      this._setText(box.value);
      box.focus();
    } else box.insert(emoji);
  }

  _onPick(e: CustomEvent<SearchListPick>): void {
    const shortcode = typedShortcode(this.text);
    if (shortcode) {
      const start = this.text.slice(0, this.text.length - shortcode.length - 1);
      this._setText(`${start}${e.detail.item.id} `);
      this._box?.focus();
      return;
    }
    const typed = typedName(this.text);
    if (typed !== undefined) this._mention(e.detail.item.id, typed);
  }

  _matches() {
    const listed = this._listed();
    return html`<str-search-list
      class="matches"
      part="menu"
      for=${TEXT_ID}
      ?open=${listed.length > 0}
      .items=${listed}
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
        <str-emoji-button
          exportparts="button, menu"
          .custom=${this.customEmoji}
          @str-emoji=${(e: CustomEvent<EmojiPick>) => this._insert(e.detail.emoji)}
        ></str-emoji-button>
        <button
          type="button"
          class="send str-icon-button str-filled"
          part="button primary"
          aria-label=${m.send}
          title=${m.send}
          ?disabled=${!this._canSend}
          @click=${() => this._send()}
        >
          ${icon('send')}
        </button>
      </div>
      <div class="security" part="hint" title=${this.securityHint}>
        ${this._problem() || this._progress()}
      </div>
      ${fieldDialog(this)} ${filesDialog(this)} ${askDialog(this)}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-chat-input': StrChatInput;
  }
}
