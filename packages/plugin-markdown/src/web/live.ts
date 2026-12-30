/**
 * <str-markdown-live>: a Markdown text box that formats as the user types. The text stays Markdown
 * (`value`), its signs shown faint; `format(format)` formats the selection (`formatMarkdown`), as
 * do Ctrl/⌘ B, I, E, K and Shift X. Fires `input` (composed) when the value changes. Enter makes a
 * new line unless a listener prevents it (e.g. to send). Part: `input`.
 */

import { StrElement, strStyles } from '@stufftr/ui/web';
import { html } from 'lit';
import { customElement, property, query } from 'lit/decorators.js';
import { formatMarkdown, type MarkdownEdit, type MarkdownFormat, shortcutFormat } from '../format';
import { boxText, type MentionName, runsHtml, select, selectionIn } from './liveDom';
import { markdownLiveStyles } from './liveStyles';

/** Bare npubs and nprofiles in a text, as mentions (NIP-27) */
const asMentions = (text: string): string =>
  text.replace(/(^|[^:\w])((?:npub1|nprofile1)[a-z0-9]{20,})/g, '$1nostr:$2');

/** Typing within this time is one step of undo */
const UNDO_PAUSE_MS = 1000;
const UNDO_STEPS = 100;

@customElement('str-markdown-live')
export class StrMarkdownLive extends StrElement {
  static override styles = [...strStyles, markdownLiveStyles];

  @property() value = '';
  @property() placeholder = '';
  /** Its name for screen readers; default: the placeholder */
  @property() label = '';
  /**
   * Shows a mention (`nostr:npub1…`) as a name, e.g. `@Alice`; pasted bare npubs become mentions.
   * Give a new function when names change (profiles loaded): the box shows them then.
   */
  @property({ attribute: false }) names?: MentionName;

  @query('.box') _box?: HTMLDivElement;
  _history: MarkdownEdit[] = [];
  _step = -1;
  _typedAt = 0;
  _composing = false;

  override updated(changed: Map<string, unknown>): void {
    const box = this._box;
    if (!box) return;
    if (boxText(box) === this.value) {
      // Names came: shown in place, the caret kept
      const at = changed.has('names') ? selectionIn(box) : undefined;
      if (this._paint() && at) select(box, at.start, at.end);
      return;
    }
    // Set from outside: a new start for undo, the caret at the end
    const end = this.value.length;
    this._history = [{ text: this.value, start: end, end }];
    this._step = 0;
    this._paint();
    if (this._focused()) select(box, end, end);
  }

  override focus(options?: FocusOptions): void {
    const box = this._box;
    if (!box) return;
    // From elsewhere, the caret goes to the end (the browser puts it at the start)
    const was = this._focused();
    box.focus(options);
    if (!was || !selectionIn(box)) select(box, this.value.length, this.value.length);
  }

  /** Formats the selection, or takes the format away */
  format(format: MarkdownFormat): void {
    const box = this._box;
    if (!box) return;
    const at = selectionIn(box) ?? { start: this.value.length, end: this.value.length };
    box.focus();
    this._apply(formatMarkdown({ text: this.value, ...at }, format));
  }

  /** Puts plain text (e.g. an emoji) where the caret is, or was when the box was left */
  insert(text: string): void {
    const box = this._box;
    if (!box) return;
    const end = this.value.length;
    const at = selectionIn(box) ?? this._left ?? { start: end, end };
    box.focus();
    const caret = at.start + text.length;
    const value = this.value.slice(0, at.start) + text + this.value.slice(at.end);
    this._apply({ text: value, start: caret, end: caret });
  }

  /** The selection when the box was left */
  _left?: { start: number; end: number };

  _focused(): boolean {
    return this.shadowRoot?.activeElement === this._box;
  }

  /** Shows the value formatted; only when it looks different, so the caret stays */
  _paint(): boolean {
    const box = this._box;
    const html = runsHtml(this.value, this.names);
    if (!box || box.innerHTML === html) return false;
    box.innerHTML = html;
    return true;
  }

  _remember(edit: MarkdownEdit, typing: boolean): void {
    const now = Date.now();
    const join = typing && now - this._typedAt < UNDO_PAUSE_MS && this._step > 0;
    this._typedAt = typing ? now : 0;
    this._history = [...this._history.slice(0, join ? this._step : this._step + 1), edit].slice(
      -UNDO_STEPS
    );
    this._step = this._history.length - 1;
  }

  _show(edit: MarkdownEdit): void {
    this.value = edit.text;
    this._paint();
    if (this._box) select(this._box, edit.start, edit.end);
    this.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
  }

  _apply(edit: MarkdownEdit): void {
    this._remember(edit, false);
    this._show(edit);
  }

  _undo(by: number): void {
    const edit = this._history[this._step + by];
    if (!edit) return;
    this._step += by;
    this._show(edit);
  }

  /** `fire`: tell the host's listeners; the browser's own `input` reaches them anyway */
  _onInput(fire: boolean): void {
    const box = this._box;
    if (this._composing || !box) return;
    const text = boxText(box).replaceAll(' ', ' ');
    const at = selectionIn(box) ?? { start: text.length, end: text.length };
    this._remember({ text, ...at }, true);
    this.value = text;
    if (this._paint()) select(box, at.start, at.end);
    if (fire) this.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
  }

  _onBeforeInput(e: InputEvent): void {
    const box = this._box;
    if (!box) return;
    if (e.inputType === 'historyUndo' || e.inputType === 'historyRedo') {
      e.preventDefault();
      this._undo(e.inputType === 'historyUndo' ? -1 : 1);
    } else if (e.inputType === 'insertFromPaste' && this.names) {
      // A pasted npub is a mention
      const pasted = e.dataTransfer?.getData('text/plain') ?? '';
      const text = asMentions(pasted);
      if (text === pasted) return;
      e.preventDefault();
      this._insert(text);
    } else if (e.inputType === 'insertParagraph' || e.inputType === 'insertLineBreak') {
      // A new line as text, not as the browser's blocks
      e.preventDefault();
      this._insert('\n');
    }
  }

  /** Puts `text` in place of the selection, the caret after it */
  _insert(text: string): void {
    const box = this._box;
    if (!box) return;
    const end = this.value.length;
    const at = selectionIn(box) ?? { start: end, end };
    const value = this.value.slice(0, at.start) + text + this.value.slice(at.end);
    const caret = at.start + text.length;
    this._apply({ text: value, start: caret, end: caret });
  }

  _onKey(e: KeyboardEvent): void {
    const format = shortcutFormat(e);
    if (format) {
      e.preventDefault();
      this.format(format);
      return;
    }
    // Some browsers don't send undo as an input event
    const key = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && (key === 'z' || key === 'y')) {
      e.preventDefault();
      this._undo(key === 'y' || e.shiftKey ? 1 : -1);
    }
  }

  override render() {
    return html`<div
      class="box str-input"
      part="input"
      contenteditable="plaintext-only"
      role="textbox"
      aria-multiline="true"
      aria-label=${this.label || this.placeholder}
      placeholder=${this.placeholder}
      aria-placeholder=${this.placeholder}
      @blur=${() => {
        this._left = this._box && selectionIn(this._box);
      }}
      @input=${() => this._onInput(false)}
      @beforeinput=${(e: InputEvent) => this._onBeforeInput(e)}
      @keydown=${(e: KeyboardEvent) => this._onKey(e)}
      @compositionstart=${() => {
        this._composing = true;
      }}
      @compositionend=${() => {
        this._composing = false;
        this._onInput(true);
      }}
    ></div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-markdown-live': StrMarkdownLive;
  }
}
