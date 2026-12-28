/**
 * @stufftr/plugin-media - <str-media-input>
 *
 * Multi-file media upload / URL input with drag & drop, gallery, and preview.
 * Uploads files to nostr.build (free Nostr media hosting), photos shrunk on the device to
 * the quality the user picks (remembered for next time).
 *
 * Accepts .value (string[]) and .field (PostField).
 * Dispatches 'str-value-changed' with { detail: { value: string[] } }.
 */

import { dismissActivity, startActivity } from '@stufftr/plugins/activity';
import type { PostField } from '@stufftr/plugins/types';
import { StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/choice-list';
import '@stufftr/ui/web/drop-zone';
import {
  prefersEncryptedFiles,
  prefersUploadLater,
  UPLOAD_LATER_EVENT,
} from '@stufftr/local/browser';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { pastedFiles } from '../browser/clipboard';
import { compressImage, rememberQuality } from '../browser/compress';
import { deferFile } from '../browser/deferred';
import { DEFAULT_MAX_SIZE, uploadFailureText, uploadQuality } from '../browser/upload';
import { prepareUploadLater } from '../browser/uploadLater';
import { uploadMedia } from '../browser/uploadMedia';
import { waitsFor } from '../browser/waitsFor';
import {
  isMediaQuality,
  MEDIA_QUALITIES,
  MEDIA_QUALITY_PRESETS,
  type MediaPluginConfig,
  maxFiles,
  toArray,
} from '../core';
import { rememberMediaFile } from '../mediaFiles';
import { chooseLabel, formatBytes, type MediaMessages, mediaMessages } from '../mediaMessages';
import { targetHost, uploadTargets } from '../uploadServers';
import { accepts, hasTouchScreen, renderPhonePicker } from './camera';
import { renderInputGallery } from './inputGallery';
import { mediaInputStyles } from './inputStyles';
import { renderWaitOptions } from './waitOptions';

@customElement('str-media-input')
export class StrMediaInput extends StrElement {
  static override styles = [...strStyles, mediaInputStyles];

  @property({ type: Array })
  value: string[] = [];

  @property({ type: Object })
  field: PostField | null = null;

  @property({ type: Object })
  messages: Partial<MediaMessages> = {};

  /** What's uploading now, e.g. "Uploading a.jpg (1/3)", with the sizes */
  @state() private _uploading = '';
  @state() private _uploadDetail = '';
  /** Percent sent; undefined while waiting to try again */
  @state() private _uploadProgress: number | undefined = 0;
  @state() private _uploadError = '';
  /**
   * Keep the files on the device instead of uploading them (`deferFile`): the value is their
   * local URLs, and the app sends them itself, e.g. encrypted in a private chat
   */
  @property({ type: Boolean }) defer = false;

  /** Offer "Upload later" (the composer's `upload-later`; a field's `uploadLater: false` refuses) */
  @property({ type: Boolean, attribute: 'upload-later' }) uploadLater = false;
  /** Upload later (on wifi or when the user asks): the user's choice, remembered */
  @state() private _uploadLater = prefersUploadLater();
  /** Offer "Encrypt, for a private space" (#790): the post can go to one */
  @property({ type: Boolean, attribute: 'encrypt-files' }) encryptFiles = false;
  /** The post can be saved as a draft: files wait until it is published (#980) */
  @property({ type: Boolean }) drafts = false;
  @state() private _encryptFiles = prefersEncryptedFiles();
  /** Why upload later didn't apply */
  @state() private _uploadNote = '';
  @state() private _urlInput = '';
  /** A phone or tablet: a compact row instead of the drop zone */
  private readonly _touch = hasTouchScreen();
  /** The quality picked here, until then the remembered one */
  @state() private _quality = '';

  override connectedCallback(): void {
    super.connectedCallback();
    this.addEventListener('paste', this._handlePaste);
    // One setting with the post's ▾ menu (#721): its checkbox follows it
    window.addEventListener(UPLOAD_LATER_EVENT, this._followUploadLater);
    this._followUploadLater();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.removeEventListener('paste', this._handlePaste);
    window.removeEventListener(UPLOAD_LATER_EVENT, this._followUploadLater);
  }

  private _followUploadLater = (): void => {
    this._uploadLater = prefersUploadLater();
    this._encryptFiles = prefersEncryptedFiles();
  };

  private get _m(): MediaMessages {
    return mediaMessages(this.messages);
  }

  private get _config(): MediaPluginConfig {
    return (this.field?.input as MediaPluginConfig) || {};
  }

  private get _accept(): string {
    return this._config.accept?.join(',') ?? 'image/*,video/*';
  }

  private get _maxSize(): number {
    return this._config.maxSize ?? DEFAULT_MAX_SIZE;
  }

  private get _maxMb(): number {
    return Math.round(this._maxSize / (1024 * 1024));
  }

  private get _maxFiles(): number {
    return maxFiles(this.field);
  }

  private get _urls(): string[] {
    return toArray(this.value);
  }

  private _emitValue(urls: string[]) {
    this.value = urls;
    this.dispatchEvent(
      new CustomEvent('str-value-changed', {
        detail: { value: urls },
        bubbles: true,
        composed: true,
      })
    );
  }

  private _addUrl(url: string) {
    if (this._urls.length >= this._maxFiles) return;
    this._emitValue([...this._urls, url]);
  }

  private _removeUrl(index: number) {
    this._emitValue(this._urls.filter((_, i) => i !== index));
  }

  /** Adds files as if dropped (e.g. shared from another app; `addFilesToComposer`) */
  get addFiles(): ((files: File[]) => Promise<void>) | undefined {
    // A field for links only takes none
    if (this._config.allowUpload === false) return undefined;
    return (files) => this._uploadFiles(files);
  }

  /**
   * Ctrl+V / ⌘V anywhere in the field (the URL input, the focused drop zone): pasted photos and
   * videos upload; pasted text stays a paste into the input
   */
  private _handlePaste = (e: ClipboardEvent) => {
    const files = pastedFiles(e, this._config.accept);
    if (files.length === 0) return;
    e.preventDefault();
    void this._uploadFiles(files);
  };

  private _openFilePicker() {
    (this.shadowRoot?.querySelector('.file-input') as HTMLInputElement)?.click();
  }

  private _handleFileSelected(e: Event) {
    const input = e.target as HTMLInputElement;
    if (input.files) {
      void this._uploadFiles(Array.from(input.files));
      input.value = '';
    }
  }

  // --- Upload ---

  private _pickQuality(value: string) {
    if (!isMediaQuality(value)) return;
    this._quality = value;
    rememberQuality(value);
  }

  /** Cancels the running batch */
  private _abort?: AbortController;

  /** One after another, so each gets the whole connection and the order is kept */
  private async _uploadFiles(files: File[]) {
    const batch = files.slice(0, this._maxFiles - this._urls.length);
    const controller = new AbortController();
    this._abort = controller;
    this._uploadError = '';
    for (const [index, file] of batch.entries()) {
      if (controller.signal.aborted) break;
      const count = batch.length > 1 ? ` (${index + 1}/${batch.length})` : '';
      await this._uploadFile(file, count, controller);
    }
    this._uploading = '';
  }

  private async _uploadFile(file: File, count: string, controller: AbortController) {
    const m = this._m;
    this._uploading = `${m.preparing(file.name)}${count}`;
    this._uploadDetail = '';
    this._uploadProgress = 0;
    // Shown here, not in <str-activity>; the composer waits for it before publishing
    const activity = startActivity(m.uploading(file.name), {
      blocksPublish: true,
      hidden: true,
      cancel: () => controller.abort(),
    });
    try {
      const quality = isMediaQuality(this._quality) ? this._quality : uploadQuality(this._config);
      const upload = await compressImage(file, quality);
      if (upload.size > this._maxSize) throw new Error(m.tooLarge(this._maxMb));
      this._uploadDetail = m.sizes(formatBytes(file.size), formatBytes(upload.size));
      if (this.defer) {
        this._addUrl(deferFile(upload));
        activity.done();
        return;
      }
      const wait = waitsFor(this, this._config);
      if (wait) {
        this._addUrl(await this._prepareLater(upload, wait === 'publish'));
        activity.done();
        return;
      }
      this._uploading = `${m.uploading(file.name)}${count}`;
      const { url } = await uploadMedia(upload, {
        config: this._config,
        signal: controller.signal,
        onProgress: (fraction) => {
          this._uploadProgress = Math.round(fraction * 100);
        },
        onWait: (offline) => {
          this._uploading = offline ? m.waitingForConnection(file.name) : m.interrupted(file.name);
          this._uploadProgress = undefined;
        },
        onRetry: (attempt, attempts) => {
          this._uploading = m.retrying(file.name, attempt, attempts);
          this._uploadProgress = 0;
        },
        onServer: (host) => {
          this._uploading = m.otherServer(file.name, host);
          this._uploadProgress = 0;
        },
      });
      this._addUrl(url);
      activity.done();
    } catch (err) {
      if (controller.signal.aborted) {
        dismissActivity(activity.id);
        return;
      }
      this._uploadError = uploadFailureText(err, file.name, m);
      activity.fail(this._uploadError);
    }
  }

  /** Prepared to upload later: its URL (a placeholder without a Blossom server: signed later) */
  private async _prepareLater(file: File, atPublish: boolean): Promise<string> {
    const { url } = await prepareUploadLater(file, this._config, { atPublish });
    if (!atPublish && url.startsWith('pending:')) this._uploadNote = this._m.uploadLaterSignLater;
    return url;
  }

  // --- URL input ---

  private _handleUrlKeypress(e: KeyboardEvent) {
    if (e.key === 'Enter') {
      e.preventDefault();
      this._applyUrl();
    }
  }

  private _applyUrl() {
    const url = this._urlInput.trim();
    if (url) {
      this._addUrl(url);
      this._urlInput = '';
    }
  }

  override render() {
    const m = this._m;
    const showUpload = this._config.allowUpload !== false;
    const showUrl = this._showUrl;
    const canAddMore = this._urls.length < this._maxFiles;

    return html`
      <div class="container ${this._touch ? 'touch' : ''}">
        ${this._urls.length > 0 ? this._renderGallery() : nothing}
        ${canAddMore && showUpload ? this._renderDropZone() : nothing}
        ${canAddMore && showUpload && this._config.qualityChoice !== false && accepts(this._accept, 'image') ? this._renderQuality() : nothing}
        ${canAddMore && showUpload && !this.defer ? this._renderWaitOptions() : nothing}
        ${
          canAddMore && showUpload && showUrl
            ? html`<div class="url-row"><span class="separator">${m.or}</span></div>`
            : nothing
        }
        ${
          canAddMore && showUrl
            ? html`
              <div class="url-row">
                <input
                  class="url-input str-input" part="input"
                  type="url"
                  placeholder=${m.urlPlaceholder}
                  .value=${this._urlInput}
                  @input=${(e: Event) => {
                    this._urlInput = (e.target as HTMLInputElement).value;
                  }}
                  @keypress=${this._handleUrlKeypress}
                />
              </div>
            `
            : nothing
        }
        ${this._uploading ? this._renderUploadStatus() : nothing}
        ${this._uploadError ? html`<div class="str-message str-error" part="error">${this._uploadError}</div>` : nothing}

        ${this._renderCount(canAddMore && showUpload)}
      </div>
    `;
  }

  /** How many files of how many; on phones it's in the picker's hint line */
  private _renderCount(picker: boolean) {
    if (this._touch && picker) return nothing;
    const m = this._m;
    return html`<div class="str-hint" part="hint">${m.fileCount(this._urls.length, this._maxFiles)}</div>`;
  }

  /** The running upload: progress, what's happening (also retries), and Cancel */
  private _renderUploadStatus() {
    return html`
      <div class="progress-bar">
        <div class="progress-fill" style="width: ${this._uploadProgress ?? 0}%"></div>
      </div>
      <div class="upload-status" role="status">
        ${this._uploading}
        ${this._uploadProgress === undefined ? nothing : `${this._uploadProgress}%`}
        ${this._uploadDetail ? html`· ${this._uploadDetail}` : nothing}
        <button type="button" class="str-button str-text str-small" part="button" @click=${() => this._abort?.abort()}>
          ${this._m.cancel}
        </button>
      </div>
    `;
  }

  private _renderWaitOptions() {
    if (this._config.uploadLater === false) return nothing;
    return renderWaitOptions({
      messages: this._m,
      ...(this.uploadLater ? { uploadLater: this._uploadLater } : {}),
      ...(this.encryptFiles ? { encryptFiles: this._encryptFiles } : {}),
      note: this._uploadNote,
      onChange: (choice, on) => {
        if (choice === 'encryptFiles') this._encryptFiles = on;
        else {
          this._uploadLater = on;
          this._uploadNote = '';
        }
      },
    });
  }

  private _renderQuality() {
    const m = this._m;
    const selected = isMediaQuality(this._quality) ? this._quality : uploadQuality(this._config);
    const options = MEDIA_QUALITIES.map((value) => ({
      value,
      label: m.qualityLevels[value],
      description: m.qualityDescription(value, MEDIA_QUALITY_PRESETS[value]?.maxSide),
    }));
    return html`<str-choice-list
      class="quality"
      label=${m.quality}
      hint=${this._config.keepMetadata ? m.qualityHintKeepsMetadata : m.qualityHint}
      value=${selected}
      .options=${options}
      ?disabled=${this._uploading !== ''}
      @change=${(e: CustomEvent<string>) => this._pickQuality(e.detail)}
    ></str-choice-list>`;
  }

  private _renderGallery() {
    return renderInputGallery({
      urls: this._urls,
      messages: this._m,
      alt: this._config.alt === true,
      onRemove: (index) => this._removeUrl(index),
      onAlt: (url, alt) => {
        rememberMediaFile({ url, alt });
        this._emitValue([...this._urls]);
      },
    });
  }

  /** Kept files go out with the app's message: a URL entered here wouldn't */
  private get _showUrl(): boolean {
    return this._config.allowUrl !== false && !this.defer;
  }

  /** Where files go: the server, or nowhere yet (`defer`) */
  private _dropHint(host: string): string {
    return this.defer ? this._m.keptHint(this._maxMb) : this._m.dropHint(host, this._maxMb);
  }

  private _renderDropZone() {
    const m = this._m;
    // The user's own servers come first once they're known; without them, the field's first
    const [first] = uploadTargets(this._config);
    const host = first ? targetHost(first) : '';
    if (this._touch) {
      const hint = `${this._dropHint(host)} · ${m.fileCount(this._urls.length, this._maxFiles)}`;
      return html`${renderPhonePicker(
        this._accept,
        m,
        hint,
        () => this._openFilePicker(),
        (files) => void this._uploadFiles(files)
      )}
        <input class="file-input" type="file" accept=${this._accept} multiple @change=${this._handleFileSelected} />`;
    }
    return html`<str-drop-zone
      class="drop-zone"
      label=${chooseLabel(this._config.accept, m)}
      hint=${`${m.dropOrPaste} · ${this._dropHint(host)}`}
      accept=${this._accept}
      multiple
      ?disabled=${this._uploading !== ''}
      @files=${(e: CustomEvent<File[]>) => void this._uploadFiles(e.detail)}
    ></str-drop-zone>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-media-input': StrMediaInput;
  }
}
