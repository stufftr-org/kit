/**
 * <str-qr-scan>: reads a QR code with the camera, from an image, or takes its pasted text, and
 * fires `str-qr-scan` (detail: the text). It opens nothing: what the text is for is the caller's.
 * The camera runs while the element is on the page and nothing was read yet; nothing leaves the
 * device. In a cross-origin iframe the page has to grant `allow="camera"`.
 * Parts: `video`, `button`, `input`, `error`.
 */

import { StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/drop-zone';
import { css, html, nothing } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';
import { readQr } from '../browser';
import { DEFAULT_QR_SCAN_MESSAGES, type QrScanMessages } from './qrMessages';

/** Between two looks at the camera's picture */
const LOOK_MS = 200;

@customElement('str-qr-scan')
export class StrQrScan extends StrElement {
  static override styles = [
    ...strStyles,
    css`
      :host {
        display: flex;
        flex-direction: column;
        gap: var(--str-space-3);
      }
      video {
        width: 100%;
        max-height: 50dvh;
        object-fit: cover;
        border-radius: var(--str-radius-md);
        background: var(--str-color-surface-container);
      }
      form {
        display: flex;
        gap: var(--str-space-2);
      }
      .str-input {
        flex: 1;
        min-width: 0;
      }
    `,
  ];

  @property({ attribute: false }) messages: Partial<QrScanMessages> = {};

  @state() _hasCamera = true;
  @state() _error = '';

  @query('video') _video?: HTMLVideoElement;
  @query('input') _input?: HTMLInputElement;

  _stream?: MediaStream;

  override connectedCallback(): void {
    super.connectedCallback();
    void this._start();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this._stop();
  }

  _stop(): void {
    for (const track of this._stream?.getTracks() ?? []) track.stop();
    this._stream = undefined;
  }

  async _start(): Promise<void> {
    const stream = await navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: 'environment' } })
      .catch(() => undefined);
    this._hasCamera = !!stream;
    if (!stream) return;
    this._stream = stream;
    // Closed while the browser asked
    if (!this.isConnected) return this._stop();
    await this.updateComplete;
    if (!this._video) return this._stop();
    this._video.srcObject = stream;
    await this._video.play().catch(() => undefined);
    void this._look(stream);
  }

  async _look(stream: MediaStream): Promise<void> {
    while (this._stream === stream && this._video) {
      const isPlaying = this._video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA;
      const text = isPlaying ? await readQr(this._video).catch(() => undefined) : undefined;
      if (text && this._stream === stream) return this._found(text);
      await new Promise((done) => setTimeout(done, LOOK_MS));
    }
  }

  _found(text: string): void {
    this._stop();
    this.dispatchEvent(
      new CustomEvent('str-qr-scan', { detail: text, bubbles: true, composed: true })
    );
  }

  async _readFile(file: File | undefined): Promise<void> {
    if (!file) return;
    this._error = '';
    const text = await createImageBitmap(file)
      .then(readQr)
      .catch(() => undefined);
    if (text) this._found(text);
    else this._error = { ...DEFAULT_QR_SCAN_MESSAGES, ...this.messages }.noCode;
  }

  _usePasted(event: SubmitEvent): void {
    event.preventDefault();
    const text = this._input?.value.trim();
    if (text) this._found(text);
  }

  override render() {
    const m = { ...DEFAULT_QR_SCAN_MESSAGES, ...this.messages };
    return html`${
      this._hasCamera
        ? html`<video part="video" muted playsinline aria-label=${m.aim}></video>`
        : nothing
    }
      <p class="str-hint" role="status">${this._hasCamera ? m.aim : m.noCamera}</p>
      <str-drop-zone
        label=${m.chooseImage}
        accept="image/*"
        exportparts="button"
        @files=${(e: CustomEvent<File[]>) => void this._readFile(e.detail[0])}
      ></str-drop-zone>
      ${this._error ? html`<p class="str-message str-error" part="error" role="alert">${this._error}</p>` : nothing}
      <form @submit=${this._usePasted}>
        <input class="str-input" part="input" aria-label=${m.paste} placeholder=${m.paste} />
        <button type="submit" class="str-button str-tonal" part="button">${m.use}</button>
      </form>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-qr-scan': StrQrScan;
  }
}
