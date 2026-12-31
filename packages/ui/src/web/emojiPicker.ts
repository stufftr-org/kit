/**
 * <str-emoji-picker>: all emoji, by group and with a search. Fires `str-emoji` (`{ emoji }`) for
 * the one picked. The library behind it (emoji-picker-element) and the emoji load when the first
 * picker is on the page; nothing comes from another host. The library keeps the emoji and the
 * ones used most in a database of the browser. Colors come from the tokens.
 */

import type { Picker } from 'emoji-picker-element';
import { css, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { StrElement } from './strElement';
import { strStyles } from './styles';

export interface EmojiPick {
  emoji: string;
}

/**
 * The newest emoji offered: those of 2022, which today's systems draw. Without a version the
 * library tries out what the system draws, but waits for an idle moment: on a busy page (a chat
 * that loads) the picker stays empty, and says nothing
 */
const EMOJI_VERSION = 15;

/** The library with our emoji: it takes them by address only */
const makePicker = async (): Promise<Picker> => {
  const [{ Picker: EmojiPicker }, { emojiData }] = await Promise.all([
    import('emoji-picker-element'),
    import('../emojiData'),
  ]);
  const dataSource = `data:application/json,${encodeURIComponent(JSON.stringify(emojiData))}`;
  return new EmojiPicker({ dataSource, emojiVersion: EMOJI_VERSION });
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

  @state() _picker?: Picker;

  override connectedCallback(): void {
    super.connectedCallback();
    if (this._picker) return;
    void makePicker().then(
      (picker) => {
        picker.addEventListener('emoji-click', (e) => {
          const emoji = e.detail.unicode;
          if (emoji) this._pick({ emoji });
        });
        this._picker = picker;
      },
      (error: unknown) => console.warn('Couldn’t load the emoji', error)
    );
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
