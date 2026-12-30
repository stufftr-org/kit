/**
 * @stufftr/local/web/backup - <str-post-backup>: saves what this browser keeps for the account in
 * an encrypted file, and loads one back (#499, #852). It lists what goes into it (`backupParts`).
 * Parts: `title`, `hint`, `button`, `primary`, `error`.
 */

import { type AccountSigner, getPublicKey, onKnownPublicKeyChange } from '@stufftr/signer';
import { StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/drop-zone';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { backupParts, type LoadedPart, onBackupPartsChange } from '../backup';
import { downloadBackup, loadBackupFile, registerLocalBackup } from '../browser/backup';
import { type BackupMessages, DEFAULT_BACKUP_MESSAGES } from './backupMessages';

@customElement('str-post-backup')
export class StrPostBackup extends StrElement {
  static override styles = [...strStyles];

  /** Whose; default the signed-in user */
  @property() pubkey = '';
  /** What opens a file; default the page's signer */
  @property({ attribute: false }) signer?: AccountSigner;
  @property({ attribute: false }) messages?: Partial<BackupMessages>;

  @state() _user = '';
  @state() _busy = false;
  @state() _saved = false;
  @state() _loaded?: readonly LoadedPart[];
  @state() _error = '';
  _stops: (() => void)[] = [];

  override connectedCallback(): void {
    super.connectedCallback();
    registerLocalBackup();
    this._stops = [
      onBackupPartsChange(() => this.requestUpdate()),
      onKnownPublicKeyChange((pubkey) => {
        this._user = pubkey ?? '';
      }),
    ];
    if (!this.pubkey) {
      getPublicKey().then(
        (pubkey) => {
          this._user = pubkey;
        },
        () => {}
      );
    }
  }

  override disconnectedCallback(): void {
    for (const stop of this._stops.splice(0)) stop();
    super.disconnectedCallback();
  }

  get _m(): BackupMessages {
    return { ...DEFAULT_BACKUP_MESSAGES, ...this.messages };
  }

  _name(id: string): string {
    return this._m.parts[id] ?? backupParts().find((part) => part.id === id)?.label ?? id;
  }

  /** Runs one thing at a time; `run` returns what went wrong */
  async _run(run: () => Promise<Error | undefined>): Promise<void> {
    if (this._busy) return;
    Object.assign(this, { _busy: true, _saved: false, _loaded: undefined, _error: '' });
    this._error = (await run())?.message ?? '';
    this._busy = false;
  }

  _save(pubkey: string): Promise<void> {
    return this._run(async () => {
      const done = await downloadBackup(pubkey);
      this._saved = done.success;
      return done.success ? undefined : done.error;
    });
  }

  _load(pubkey: string, file?: File): Promise<void> {
    return this._run(async () => {
      if (!file) return undefined;
      const done = await loadBackupFile(pubkey, file, this.signer);
      if (!done.success) return done.error;
      this._loaded = done.data;
      return undefined;
    });
  }

  _result() {
    const m = this._m;
    if (this._error) {
      return html`<p class="str-message str-error" part="error" role="alert">${this._error}</p>`;
    }
    if (this._saved) return html`<p class="str-message" role="status">${m.saved}</p>`;
    if (!this._loaded) return nothing;
    const shown = this._loaded.filter(({ added, error }) => added > 0 || error);
    if (shown.length === 0) return html`<p class="str-message" role="status">${m.nothingNew}</p>`;
    return html`<div class="str-message" role="status">
      ${shown.map(
        ({ id, added, error }) =>
          html`<div>${error ? m.failed(this._name(id), error) : m.added(this._name(id), added)}</div>`
      )}
    </div>`;
  }

  override render() {
    const m = this._m;
    const pubkey = this.pubkey || this._user;
    return html`<h3 class="str-title" part="title">${m.heading}</h3>
      <p class="str-hint" part="hint">${m.about}</p>
      <p class="str-hint" part="hint">
        ${m.contains} ${backupParts()
          .map(({ id }) => this._name(id))
          .join(', ')}
      </p>
      <p class="str-hint" part="hint">${m.secrets}</p>
      <p class="str-hint" part="hint">${m.without}</p>
      ${
        pubkey
          ? html`<p>
                <button
                  type="button"
                  class="str-button str-filled"
                  part="button primary"
                  ?disabled=${this._busy}
                  @click=${() => void this._save(pubkey)}
                >
                  ${m.save}
                </button>
              </p>
              <str-drop-zone
                label=${m.load}
                hint=${m.loadHint}
                ?disabled=${this._busy}
                @files=${(e: CustomEvent<File[]>) => void this._load(pubkey, e.detail[0])}
              ></str-drop-zone>`
          : html`<p class="str-hint" part="hint">${m.signIn}</p>`
      }
      ${this._result()}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-post-backup': StrPostBackup;
  }
}
