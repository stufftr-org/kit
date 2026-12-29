/**
 * <str-chat-file>: a message's photo, video, sound or file. `auto` loads it at once; otherwise it
 * waits for a click, as the server it's on sees who loads it. Photos open in a lightbox. A file
 * is loaded once per page (`fileUrl`): a row made again shows it without loading it again.
 * Parts: `media`, `button`.
 */

import { StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/lightbox';
import type { StrLightbox } from '@stufftr/ui/web/lightbox';
import { css, html, nothing } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';
import { fileUrl, loadFile } from '../browser/sendFile';
import type { Chat } from '../chat';
import { type ChatMessages, DEFAULT_CHAT_MESSAGES } from '../chatMessages';
import { manifestInJson, type SentManifest } from '../manifestIn';
import type { Attachment, ChatMessage } from '../types';
import './manifestCard';

/** A file that may be a manifest (#848) */
const isJson = ({ type, name }: Attachment): boolean =>
  type === 'application/json' || !!name?.toLowerCase().endsWith('.json');

@customElement('str-chat-file')
export class StrChatFile extends StrElement {
  static override styles = [
    ...strStyles,
    css`
      :host {
        display: block;
      }
      img,
      video {
        display: block;
        max-width: 100%;
        max-height: 20rem;
        border-radius: var(--str-radius-md);
      }
      .photo {
        padding: 0;
        border: 0;
        background: none;
        cursor: zoom-in;
      }
    `,
  ];

  @property({ attribute: false }) chat?: Chat;
  @property({ attribute: false }) message?: ChatMessage;
  @property({ attribute: false }) attachment?: Attachment;
  @property({ type: Boolean }) auto = false;
  @property({ attribute: false }) messages: ChatMessages = DEFAULT_CHAT_MESSAGES;

  @state() _url?: string;
  /** The manifest a loaded JSON file holds */
  @state() _sent?: SentManifest;
  @state() _state: 'idle' | 'loading' | 'failed' = 'idle';
  @query('str-lightbox') _lightbox?: StrLightbox;

  override connectedCallback(): void {
    super.connectedCallback();
    // Shown again (a row moved): load it if it should have loaded meanwhile
    if (this.auto && !this._url) this.requestUpdate();
  }

  override updated(): void {
    // Only while shown: a removed row still updates, and loading there again and again froze
    // the page (#601). Once it failed, the user retries.
    if (this.auto && this.isConnected && this._state === 'idle' && !this._url) void this._load();
  }

  async _load(): Promise<void> {
    const { chat, message, attachment } = this;
    if (!chat || !message || !attachment || this._state === 'loading') return;
    this._state = 'loading';
    const url = await fileUrl(chat, message, attachment);
    // The file is kept, so this doesn't load it again
    const json = url.success && isJson(attachment) && (await loadFile(chat, message, attachment));
    const manifest = json && json.success ? manifestInJson(await json.data.text()) : undefined;
    if (manifest) this._sent = { manifest };
    // The URL is kept for the page, so it isn't revoked here when the row goes away
    if (url.success) this._url = url.data;
    this._state = url.success ? 'idle' : 'failed';
  }

  override render() {
    const { attachment, messages: m, _url: url } = this;
    if (!attachment) return nothing;
    const name = attachment.name ?? m.file;
    if (!url) {
      return html`<button
        type="button"
        class="str-button str-tonal"
        part="button"
        title=${m.loadHint}
        ?disabled=${this._state === 'loading'}
        @click=${() => void this._load()}
      >
        ${this._state === 'loading' ? m.loading : this._state === 'failed' ? m.retry : m.load(name)}
      </button>`;
    }
    if (attachment.type.startsWith('image/') && attachment.type !== 'image/svg+xml') {
      return html`<button
          type="button"
          class="photo"
          aria-label=${name}
          @click=${() => void this._lightbox?.open()}
        >
          <img part="media" src=${url} alt=${attachment.name ?? ''} />
        </button>
        <str-lightbox .slides=${[{ url, media: 'image' as const }]}></str-lightbox>`;
    }
    if (attachment.type.startsWith('video/')) {
      return html`<video part="media" src=${url} controls playsinline></video>`;
    }
    if (attachment.type.startsWith('audio/')) {
      return html`<audio part="media" src=${url} controls></audio>`;
    }
    const file = html`<a class="str-button str-tonal" part="button" href=${url} download=${name}
      >${m.download(name)}</a
    >`;
    return this._sent
      ? html`<str-chat-manifest exportparts="card, button" .sent=${this._sent} .message=${this.message} .messages=${m}
          >${file}</str-chat-manifest
        >`
      : file;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-chat-file': StrChatFile;
  }
}
