/**
 * <str-markdown-wysiwyg>: a text box that shows Markdown as readers see it (headings, bold, lists,
 * links, pictures) while it's written; its `value` stays Markdown. `format(format)` formats the
 * selection, from `<str-markdown-toolbar>` or the keys (Ctrl/⌘ B, I, E, K, Shift X). Markdown
 * signs typed at a line's start make its block (`# `, `- `, `1. `, `> `; `---` and Enter a rule),
 * and pasted Markdown is shown formatted. With `names`, mentions (`nostr:npub1…`) show as @Name.
 * Fires `input` (composed) when the value changes; Enter makes a new line unless a listener
 * prevents it (e.g. to send). Part: `input`.
 *
 * As a combobox's text field (`<str-search-list for>` pointing at it), the ARIA attributes the list
 * sets on the element (`aria-activedescendant`, `aria-controls`, `aria-expanded`,
 * `aria-autocomplete`) go to its editable area, which has the focus: the ids are looked up where
 * the element is and set as element references (`ariaActiveDescendantElement`,
 * `ariaControlsElements`), which may point out of its shadow root.
 */

import { StrElement, strStyles } from '@stufftr/ui/web';
import { html } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';
import { type MarkdownFormat, shortcutFormat } from '../format';
import { markdownFromHtml } from '../fromHtml';
import type { MentionName } from './liveDom';
import {
  around,
  atEnd,
  blockSign,
  editorHtml,
  isEmpty,
  lineBefore,
  rangeIn,
  selectRange,
  showMentions,
} from './wysiwygDom';
import { DEFAULT_MARKDOWN_WYSIWYG_MESSAGES, type MarkdownWysiwygMessages } from './wysiwygMessages';
import { markdownWysiwygStyles } from './wysiwygStyles';

const HEADINGS: Partial<Record<MarkdownFormat, string>> = { h1: 'H1', h2: 'H2', h3: 'H3' };
const COMMANDS: Partial<Record<MarkdownFormat, string>> = {
  bold: 'bold',
  italic: 'italic',
  strike: 'strikeThrough',
  list: 'insertUnorderedList',
  numbered: 'insertOrderedList',
  rule: 'insertHorizontalRule',
};

/** Blocks the caret can end in */
const TEXT_BLOCKS = new Set(['P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6']);

const SAFE_LINK = /^(https?:|mailto:|nostr:)/i;

const escapeHtml = (text: string): string =>
  text.replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c
  );

/** Bare npubs and nprofiles in a text, as mentions (NIP-27) */
const asMentions = (text: string): string =>
  text.replace(/(^|[^:\w])((?:npub1|nprofile1)[a-z0-9]{20,})/g, '$1nostr:$2');

const exec = (command: string, value?: string): boolean =>
  document.execCommand(command, false, value);

/** A combobox's attributes set on the element, which belong to its editable area */
const COMBOBOX_ARIA = [
  'aria-activedescendant',
  'aria-controls',
  'aria-expanded',
  'aria-autocomplete',
];

@customElement('str-markdown-wysiwyg')
export class StrMarkdownWysiwyg extends StrElement {
  static override styles = [...strStyles, markdownWysiwygStyles];

  @property() value = '';
  @property() placeholder = '';
  /** Its name for screen readers; default: the placeholder */
  @property() label = '';
  /** A mention's name; give a new function when names change (profiles loaded) */
  @property({ attribute: false }) names?: MentionName;
  @property({ attribute: false }) messages?: Partial<MarkdownWysiwygMessages>;

  @state() _empty = true;
  @query('.box') _box?: HTMLDivElement;
  /** The value the box shows; another one set from outside is painted */
  _shown?: string;
  _aria?: MutationObserver;

  override connectedCallback(): void {
    super.connectedCallback();
    this._aria = new MutationObserver(() => this._forwardAria());
    this._aria.observe(this, { attributes: true, attributeFilter: COMBOBOX_ARIA });
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this._aria?.disconnect();
  }

  override firstUpdated(): void {
    this._forwardAria();
  }

  /** The combobox attributes set on the element, on the box (ids as element references) */
  _forwardAria(): void {
    const box = this._box;
    if (!box) return;
    for (const name of ['aria-expanded', 'aria-autocomplete']) {
      const value = this.getAttribute(name);
      if (value === null) box.removeAttribute(name);
      else box.setAttribute(name, value);
    }
    const root = this.getRootNode() as Document | ShadowRoot;
    const byId = (id: string): Element[] => {
      const found = id && 'getElementById' in root ? root.getElementById(id) : null;
      return found ? [found] : [];
    };
    box.ariaActiveDescendantElement =
      byId(this.getAttribute('aria-activedescendant') ?? '')[0] ?? null;
    const controls = (this.getAttribute('aria-controls') ?? '').split(/\s+/).flatMap(byId);
    box.ariaControlsElements = controls.length > 0 ? controls : null;
  }

  override updated(changed: Map<string, unknown>): void {
    const box = this._box;
    if (!box) return;
    if (this.value !== this._shown) this._paint(box);
    else if (changed.has('names')) showMentions(box, this.names);
  }

  override focus(options?: FocusOptions): void {
    const box = this._box;
    if (!box) return;
    // From elsewhere, the caret goes to the end (the browser puts it at the start)
    const was = this.shadowRoot?.activeElement === box;
    box.focus(options);
    if (!was || !rangeIn(box)) this._caretAtEnd(box);
  }

  /** Formats the selection, or takes the format away */
  format(format: MarkdownFormat): void {
    const box = this._box;
    if (!box) return;
    box.focus();
    const range = rangeIn(box) ?? this._caretAtEnd(box);
    const heading = HEADINGS[format];
    const command = COMMANDS[format];
    if (heading) {
      exec('formatBlock', around(box, range.startContainer, [heading]) ? 'P' : heading);
    } else if (format === 'quote') {
      if (around(box, range.startContainer, ['BLOCKQUOTE'])) exec('outdent');
      else exec('formatBlock', 'BLOCKQUOTE');
    } else if (format === 'code') {
      this._code(box, range);
    } else if (format === 'link') {
      this._link(box, range);
    } else if (command) {
      exec(command);
    }
    this._sync(box);
  }

  /** Puts plain text (e.g. an emoji) where the caret is, or was when the box was left */
  insert(text: string): void {
    const box = this._box;
    if (!box) return;
    const left = this._left;
    box.focus();
    if (left && box.contains(left.startContainer)) selectRange(left);
    else if (!rangeIn(box)) this._caretAtEnd(box);
    exec('insertText', text);
    this._sync(box);
  }

  /** The selection when the box was left */
  _left?: Range;

  _caretAtEnd(box: HTMLElement): Range {
    const last = box.lastElementChild;
    const range = document.createRange();
    range.selectNodeContents(last && TEXT_BLOCKS.has(last.tagName) ? last : box);
    range.collapse(false);
    selectRange(range);
    return range;
  }

  _paint(box: HTMLElement): void {
    box.innerHTML = editorHtml(this.value);
    // Something to type in after a table, list or rule
    const last = box.lastElementChild;
    if (last && !TEXT_BLOCKS.has(last.tagName))
      box.append(Object.assign(document.createElement('p'), { innerHTML: '<br>' }));
    showMentions(box, this.names);
    this._shown = this.value;
    this._empty = isEmpty(box);
    if (this.shadowRoot?.activeElement === box) this._caretAtEnd(box);
  }

  /**
   * The value from the box, after the user's or a command's change. A change of its own (Enter
   * after a heading, a rule, a format) tells it with `input`, as typing does: a native one
   * isn't sent for those (review 6471440531)
   */
  _sync(box: HTMLElement): void {
    this._empty = isEmpty(box);
    const value = this._empty ? '' : markdownFromHtml(box);
    const changed = value !== this.value;
    this._shown = value;
    this.value = value;
    if (changed && !this._typing)
      this.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
  }

  /** In a native `input` (it goes on to the page itself) */
  _typing = false;

  _code(box: HTMLElement, range: Range): void {
    const code = around(box, range.commonAncestorContainer, ['CODE']);
    if (code) {
      const whole = document.createRange();
      whole.selectNode(code);
      selectRange(whole);
      exec('insertText', code.textContent ?? '');
      return;
    }
    const m = { ...DEFAULT_MARKDOWN_WYSIWYG_MESSAGES, ...this.messages };
    const text = range.toString() || m.code;
    exec('insertHTML', `<code data-new="">${escapeHtml(text)}</code>`);
    const added = box.querySelector('code[data-new]');
    added?.removeAttribute('data-new');
    if (added && range.collapsed) {
      // The word put in, selected to type over
      const inner = document.createRange();
      inner.selectNodeContents(added);
      selectRange(inner);
    }
  }

  _link(box: HTMLElement, range: Range): void {
    const link = around(box, range.commonAncestorContainer, ['A']);
    if (link) {
      const whole = document.createRange();
      whole.selectNodeContents(link);
      selectRange(whole);
      exec('unlink');
      return;
    }
    const m = { ...DEFAULT_MARKDOWN_WYSIWYG_MESSAGES, ...this.messages };
    const url = globalThis.prompt?.(m.linkUrl, 'https://')?.trim();
    box.focus();
    selectRange(range);
    if (!url || !SAFE_LINK.test(url) || url === 'https://') return;
    if (range.collapsed) exec('insertHTML', `<a href="${escapeHtml(url)}">${escapeHtml(url)}</a>`);
    else exec('createLink', url);
  }

  _onInput(e: Event): void {
    const typing = this._typing;
    this._typing = true;
    try {
      this._typed(e);
    } finally {
      this._typing = typing;
    }
  }

  _typed(e: Event): void {
    const box = this._box;
    if (!box) return;
    const input = e as InputEvent;
    if (input.inputType === 'insertText' && input.data === ' ') {
      const range = rangeIn(box);
      const line = range && lineBefore(box, range);
      const format = line ? blockSign(line) : undefined;
      if (range && line && format) {
        // The sign made the block: it goes
        range.setStart(range.startContainer, Math.max(0, range.startOffset - line.length));
        selectRange(range);
        exec('delete');
        this.format(format);
        return;
      }
    }
    this._sync(box);
  }

  _onBeforeInput(e: InputEvent): void {
    const box = this._box;
    if (!box) return;
    if (e.inputType === 'insertFromPaste' || e.inputType === 'insertFromDrop') this._paste(box, e);
    else if (e.inputType === 'insertParagraph') this._paragraph(box, e);
  }

  /** Pasted or dropped text: Markdown shows formatted, a plain line stays in its line */
  _paste(box: HTMLElement, e: InputEvent): void {
    const data = e.dataTransfer;
    const pasted = data && data.files.length === 0 ? data.getData('text/plain') : '';
    if (!pasted) return;
    e.preventDefault();
    const text = this.names ? asMentions(pasted) : pasted;
    if (/\n|[*_`#>[\]~|]/.test(text)) exec('insertHTML', editorHtml(text));
    else exec('insertText', text);
    showMentions(box, this.names);
    this._sync(box);
  }

  /** Enter: `---` before it makes a rule; at a heading's end, a paragraph follows */
  _paragraph(box: HTMLElement, e: InputEvent): void {
    const range = rangeIn(box);
    if (!range) return;
    if (lineBefore(box, range).trim() === '---') {
      e.preventDefault();
      range.setStart(range.startContainer, Math.max(0, range.startOffset - 3));
      selectRange(range);
      exec('delete');
      exec('insertHorizontalRule');
      this._sync(box);
      return;
    }
    const heading = around(box, range.startContainer, ['H1', 'H2', 'H3', 'H4', 'H5', 'H6']);
    if (!heading || !range.collapsed || !atEnd(heading, range)) return;
    e.preventDefault();
    const paragraph = document.createElement('p');
    paragraph.append(document.createElement('br'));
    heading.after(paragraph);
    const caret = document.createRange();
    caret.setStart(paragraph, 0);
    selectRange(caret);
    this._sync(box);
  }

  _onKey(e: KeyboardEvent): void {
    const format = shortcutFormat(e);
    if (format) {
      e.preventDefault();
      this.format(format);
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'u') {
      // Markdown has no underline
      e.preventDefault();
    }
  }

  override render() {
    return html`<div
      class="box str-input ${this._empty ? 'empty' : ''}"
      part="input"
      contenteditable="true"
      role="textbox"
      aria-multiline="true"
      aria-label=${this.label || this.placeholder}
      placeholder=${this.placeholder}
      aria-placeholder=${this.placeholder}
      @input=${(e: Event) => this._onInput(e)}
      @beforeinput=${(e: InputEvent) => this._onBeforeInput(e)}
      @keydown=${(e: KeyboardEvent) => this._onKey(e)}
      @focus=${() => exec('defaultParagraphSeparator', 'p')}
      @blur=${() => {
        this._left = this._box && rangeIn(this._box)?.cloneRange();
      }}
    ></div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-markdown-wysiwyg': StrMarkdownWysiwyg;
  }
}
