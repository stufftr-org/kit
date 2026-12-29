/**
 * <str-unencrypted-files>: above Publish, the files of a post for a private space that anyone can open
 * (#790). It only warns; at a file on a Blossom server a button asks that server to delete it, after
 * a question. Fires `str-file-deleted` (detail: the file's URL) for the post to take it out.
 * Internal: `StrPost` draws it.
 */

import { siteOf } from '@stufftr/core/helpers/url';
import { urlMediaType } from '@stufftr/core/nostr/noteContent';
import { canAskToDelete, deleteFile } from '@stufftr/signer';
import { StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/confirm-dialog';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import {
  DEFAULT_UNENCRYPTED_FILES_MESSAGES,
  type UnencryptedFilesMessages,
} from './unencryptedFilesMessages';
import { unencryptedFilesStyles } from './unencryptedFilesStyles';

@customElement('str-unencrypted-files')
export class StrUnencryptedFiles extends StrElement {
  static override styles = [...strStyles, unencryptedFilesStyles];

  /** Their addresses (`unencryptedFilesIn` of `@stufftr/posts`) */
  @property({ attribute: false }) files: readonly string[] = [];
  @property({ attribute: false }) messages: Partial<UnencryptedFilesMessages> = {};

  /** The file the question is about */
  @state() _asking?: string;
  @state() _busy = false;
  /** What came of the last request */
  @state() _said?: string;

  get _m(): UnencryptedFilesMessages {
    return { ...DEFAULT_UNENCRYPTED_FILES_MESSAGES, ...this.messages };
  }

  async _delete(url: string): Promise<void> {
    const m = this._m;
    const server = siteOf(url);
    this._busy = true;
    // The signer may refuse, or there is none
    const result = await deleteFile(url).catch((error: unknown) => ({
      state: 'refused' as const,
      reason: error instanceof Error ? error.message : String(error),
    }));
    this._busy = false;
    this._asking = undefined;
    if (result.state === 'refused') {
      this._said = m.fileNotDeleted(server, result.reason);
      return;
    }
    this._said = result.state === 'deleted' ? m.fileDeleted(server) : m.fileKept(server);
    this.dispatchEvent(new CustomEvent('str-file-deleted', { detail: url }));
  }

  _file(url: string) {
    return html`<li>
      ${urlMediaType(url) === 'image' ? html`<img part="media" src=${url} alt="" referrerpolicy="no-referrer" />` : nothing}
      <span class="name" title=${url}>${siteOf(url)}</span>
      <button
        type="button"
        class="str-button str-small"
        part="button"
        @click=${() => {
          this._said = undefined;
          this._asking = url;
        }}
      >
        ${this._m.deleteFile}
      </button>
    </li>`;
  }

  override render() {
    const m = this._m;
    const deletable = this.files.filter(canAskToDelete);
    return html`${
      this.files.length > 0
        ? html`<div class="str-message str-warning" part="message">
            <p class="message" role="status">${m.warning(this.files.length)}</p>
            ${deletable.length > 0 ? html`<ul>${deletable.map((url) => this._file(url))}</ul>` : nothing}
          </div>`
        : nothing
    }
    ${this._said ? html`<p class="str-message" part="message" role="status">${this._said}</p>` : nothing}
    <str-confirm-dialog
      .open=${this._asking !== undefined}
      variant="danger"
      heading=${m.deleteFileHeading}
      message=${this._asking ? m.deleteFileQuestion(siteOf(this._asking)) : ''}
      confirm-label=${m.deleteFile}
      busy-label=${m.deletingFile}
      ?busy=${this._busy}
      @str-confirm=${() => this._asking && void this._delete(this._asking)}
      @str-cancel=${() => {
        this._asking = undefined;
      }}
    ></str-confirm-dialog>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-unencrypted-files': StrUnencryptedFiles;
  }
}
