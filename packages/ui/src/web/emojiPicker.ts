/**
 * <str-emoji-picker>: all emoji, by group and with a search. Fires `str-emoji` (`{ emoji }`) for
 * the one picked. The library behind it (emoji-picker-element) and the emoji load when the first
 * picker is on the page; nothing comes from another host. The library keeps the emoji and the
 * ones used most in a database of the browser. Colors come from the tokens.
 * `custom`: emoji with pictures of their own, in a group of their own; those load from where they are.
 */

import type { Picker } from 'emoji-picker-element';
import { css, html, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type { PictureEmoji } from '../emoji';
import { StrElement } from './strElement';
import { strStyles } from './styles';

export interface EmojiPick {
  /** The character, or a custom emoji's `:shortcode:` */
  emoji: string;
  /** A custom emoji's picture */
  image?: string;
}

/** How long the picker waits for an idle moment, in milliseconds */
const IDLE_LIMIT = 200;

/**
 * The library shows its emoji, and what a search finds, in an idle moment. A busy page (chats
 * that load) has none: the picker stays empty and says nothing. The library has no option for it
 * and takes the browser's function once, while it loads, so it gets one with a limit then
 */
const loadLibrary = async (): Promise<typeof import('emoji-picker-element')> => {
  const idle = window.requestIdleCallback;
  // Safari has none: the library uses a timer there
  if (typeof idle !== 'function') return import('emoji-picker-element');
  const limited: typeof idle = (run, options) =>
    idle.call(window, run, { timeout: IDLE_LIMIT, ...options });
  window.requestIdleCallback = limited;
  try {
    return await import('emoji-picker-element');
  } finally {
    if (window.requestIdleCallback === limited) window.requestIdleCallback = idle;
  }
};

/** Once for all pickers of the page */
let library: ReturnType<typeof loadLibrary> | undefined;

/** The library with our emoji: it takes them by address only */
const makePicker = async (): Promise<Picker> => {
  library ??= loadLibrary();
  library.catch(() => {
    library = undefined;
  });
  const [{ Picker: EmojiPicker }, { emojiData }] = await Promise.all([
    library,
    import('../emojiData'),
  ]);
  const dataSource = `data:application/json,${encodeURIComponent(JSON.stringify(emojiData))}`;
  return new EmojiPicker({ dataSource });
};

@customElement('str-emoji-picker')
export class StrEmojiPicker extends StrElement {
  static override styles = [
    ...strStyles,
    css`
      :host {
        display: block;
        min-height: 20rem;
      }
      emoji-picker {
        width: 100%;
        height: 20rem;
        --background: var(--str-color-surface);
        --border-color: var(--str-color-outline-variant);
        --border-size: 0;
        --button-active-background: var(--str-color-surface-variant);
        --button-hover-background: var(--str-color-surface-variant);
        --category-font-color: var(--str-color-on-surface-variant);
        --indicator-color: var(--str-color-primary);
        --input-border-color: var(--str-color-outline);
        --input-font-color: var(--str-color-on-surface);
        --input-placeholder-color: var(--str-color-on-surface-variant);
        --outline-color: var(--str-color-primary);
      }
    `,
  ];

  @property({ attribute: false }) custom: readonly PictureEmoji[] = [];

  @state() _picker?: Picker;

  override connectedCallback(): void {
    super.connectedCallback();
    if (this._picker) return;
    void makePicker().then(
      (picker) => {
        picker.addEventListener('emoji-click', (e) => {
          const { emoji, unicode } = e.detail;
          if (unicode) this._pick({ emoji: unicode });
          else if ('url' in emoji) this._pick({ emoji: `:${emoji.name}:`, image: emoji.url });
        });
        this._picker = picker;
      },
      (error: unknown) => console.warn('Couldn’t load the emoji', error)
    );
  }

  override willUpdate(changed: PropertyValues<this>): void {
    if (!this._picker || !(changed.has('custom') || changed.has('_picker'))) return;
    this._picker.customEmoji = this.custom.map(({ shortcode, image }) => ({
      name: shortcode,
      shortcodes: [shortcode],
      url: image,
    }));
  }

  _pick(detail: EmojiPick): void {
    this.dispatchEvent(new CustomEvent<EmojiPick>('str-emoji', { detail }));
  }

  override render() {
    return html`${this._picker}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-emoji-picker': StrEmojiPicker;
  }
}
