/**
 * @stufftr/local/web/sync - <str-post-sync>: syncing drafts and settings between the user's
 * devices (#466). Shows where sync is and asks what evolustr needs from the user: turn it on,
 * confirm the first time on a device, unlock (signer, passkey or recovery phrase), and the
 * choices when the vault on the relays changed. `<str-store-settings>` in it is where the user
 * chooses what goes to their devices. Give it `.sync` from `startEvolustrSync()`
 * (`@stufftr/local/evolustr`).
 */

import { strExportParts } from '@stufftr/ui';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type { EvolustrSync, SyncDetails, SyncState, VaultChoice } from '../evolustr/syncTypes';
import { refusedBy } from '../storageDetails';
import { storageDetailsStyles, storageDetailsView } from './storageDetailsView';
import './storeSettings';
import { DEFAULT_SYNC_MESSAGES, type SyncMessages } from './syncMessages';
import { addRelay, removeRelay, type SyncRelaysView } from './syncRelays';
import { syncStyles } from './syncStyles';

@customElement('str-post-sync')
export class NostrPostSync extends StrElement {
  static override styles = [...strStyles, storageDetailsStyles, syncStyles];

  /** The sync from `startEvolustrSync()` */
  @property({ attribute: false }) sync?: EvolustrSync;
  /** Overrides of DEFAULT_SYNC_MESSAGES (e.g. translations) */
  @property({ type: Object, attribute: false }) messages: Partial<SyncMessages> = {};

  @state() _state: SyncState = { state: 'off' };
  @state() _phrase = '';
  /** "Start over" was pressed: its warning and confirmation show */
  @state() _confirmStartNew = false;
  @state() _details?: SyncDetails;
  /** Stays open when sync opens again, with other relays */
  @state() _isDetailsOpen = false;
  @state() _isChangingRelays = false;
  @state() _relayProblem?: string;
  _unsubscribe?: () => void;

  get _m(): SyncMessages {
    return { ...DEFAULT_SYNC_MESSAGES, ...this.messages };
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this._listen();
  }

  override disconnectedCallback(): void {
    this._unsubscribe?.();
    super.disconnectedCallback();
  }

  override updated(changed: Map<string, unknown>): void {
    if (changed.has('sync')) this._listen();
  }

  _listen(): void {
    this._unsubscribe?.();
    if (!this.sync) return;
    this._state = this.sync.state();
    const stopState = this.sync.subscribe((next) => {
      this._state = next;
      this._confirmStartNew = false;
      void this._loadDetails();
    });
    const stopDetails = this.sync.onDetails(() => void this._loadDetails());
    this._unsubscribe = () => {
      stopState();
      stopDetails();
    };
    void this._loadDetails();
  }

  _button(label: string, onClick: () => unknown, primary = false) {
    return html`<button
      type="button"
      class="str-button str-small ${primary ? 'str-filled' : ''}"
      part=${primary ? 'button primary' : 'button'}
      ?disabled=${!this.sync}
      @click=${onClick}
    >
      ${label}
    </button>`;
  }

  _phraseInput() {
    return html`<label part="label"
      >${this._m.phraseLabel}
      <input
        class="str-input"
        part="input"
        autocomplete="off"
        .value=${this._phrase}
        @input=${(e: Event) => {
          this._phrase = (e.target as HTMLInputElement).value;
        }}
    /></label>`;
  }

  async _loadDetails(): Promise<void> {
    this._details = await this.sync?.details().catch(() => undefined);
  }

  async _setRelays(relays: string[]): Promise<boolean> {
    this._isChangingRelays = true;
    this._relayProblem = undefined;
    const done = await this.sync?.setRelays(relays);
    this._isChangingRelays = false;
    if (done?.success === false) this._relayProblem = this._m.relayProblem(done.error.message);
    return done?.success === true;
  }

  /** What sync uses; without a relay the app keeps it on the device, so there is none to choose */
  _renderDetails(details: SyncDetails) {
    const { relays } = details;
    if (relays.length === 0) return storageDetailsView(details, this._m);
    const view: SyncRelaysView = {
      relays,
      m: this._m,
      isBusy: this._isChangingRelays,
      ...(this._relayProblem ? { problem: this._relayProblem } : {}),
      onChange: (next) => this._setRelays(next),
    };
    return storageDetailsView(details, this._m, {
      relayPart: (relay) => removeRelay(relay, view),
      relaysEnd: addRelay(view),
    });
  }

  /** Where each sort of data goes (`<str-store-settings>`) */
  _renderStores() {
    return html`<str-store-settings
      exportparts=${strExportParts}
      no-heading
      .sync=${this.sync}
    ></str-store-settings>`;
  }

  _choose(choice: VaultChoice): void {
    // Starting over leaves the old data: said first, and confirmed (#677)
    if (choice === 'startNew' && !this._confirmStartNew) {
      this._confirmStartNew = true;
      return;
    }
    this._confirmStartNew = false;
    void this.sync?.resolveVaultChange(
      choice,
      choice === 'restorePhrase' ? this._phrase : undefined
    );
  }

  /** "Connecting…", what it waits on, and after a while a way out */
  _renderConnecting(s: Extract<SyncState, { state: 'connecting' }>) {
    const m = this._m;
    const step =
      s.step && !s.otherTab ? html`<span part="hint">${m.steps[s.step]}</span>` : nothing;
    if (!s.slow) {
      return html`<span class="note" part="hint">${s.otherTab ? m.otherTab : m.connecting}</span>${step}`;
    }
    return html`<span class="note" part="hint">${m.slow}</span>${step}
      <div class="str-toolbar" part="actions">
        ${this._button(m.turnOff, () => this.sync?.turnOff())}
      </div>`;
  }

  /**
   * The vault changed, wasn't found, or the relays didn't answer: the reason, how many relays
   * answered, and the choices; Try again when it wasn't found (first when a relay didn't answer), and
   * starting over only after its warning is confirmed
   */
  _renderVaultChanged(s: Extract<SyncState, { state: 'vaultChanged' }>) {
    const m = this._m;
    const unreachable = s.reason === 'unreachable';
    const notFound = unreachable || s.reason === 'missing';
    if (this._confirmStartNew) {
      return html`<span class="str-message str-warning" part="hint">${m.startNewWarning}</span>
        <div class="str-toolbar" part="actions">
          ${this._button(m.cancel, () => {
            this._confirmStartNew = false;
          })}
          ${this._button(m.startNewConfirm, () => this._choose('startNew'), true)}
        </div>`;
    }
    return html`<span class="str-message str-warning" part="hint">${m.reasons[s.reason]}</span>
      ${s.relays ? html`<span part="hint">${m.relaysAnswered(s.relays.answered, s.relays.total)}</span>` : nothing}
      ${s.advice === 'useAnotherDevice' ? html`<span>${m.useAnotherDevice}</span>` : nothing}
      ${s.options.includes('restorePhrase') ? this._phraseInput() : nothing}
      <div class="str-toolbar" part="actions">
        ${notFound ? this._button(m.retry, () => this.sync?.turnOn(), unreachable) : nothing}
        ${s.options.map((choice) => this._button(m.choices[choice], () => this._choose(choice)))}
      </div>`;
  }

  /** Synced, or that the devices don't get the data: every relay refuses it (#1016) */
  _renderReady(strong: boolean) {
    const refused = this._details && refusedBy(this._details);
    return refused
      ? html`<span class="str-message str-error" part="error">${this._m.notPassed(refused === 'full')}</span>`
      : html`<span>${this._m.ready(strong)}</span>`;
  }

  _renderState() {
    const m = this._m;
    const s = this._state;
    const sync = this.sync;
    if (s.state === 'off') {
      return html`<span>${m.off}</span>
        <span class="note" part="hint">${m.notBackup}</span>
        <div class="str-toolbar" part="actions">${this._button(m.turnOn, () => sync?.turnOn(), true)}</div>`;
    }
    if (s.state === 'connecting') return this._renderConnecting(s);
    if (s.state === 'signedOut')
      return html`<span class="note" part="hint">${m.signedOut}</span>
        ${this._renderStores()}
        <div class="str-toolbar" part="actions">${this._button(m.turnOff, () => sync?.turnOff())}</div>`;
    if (s.state === 'ready') {
      return html`${this._renderReady(s.status?.level === 'strong')}
        <span class="note" part="hint">${m.notBackup}</span>
        ${this._renderStores()} ${
          this._details
            ? html`<details
                part="content"
                ?open=${this._isDetailsOpen}
                @toggle=${(e: Event) => {
                  this._isDetailsOpen = (e.target as HTMLDetailsElement).open;
                }}
              >
                <summary part="label">${m.details}</summary>
                ${this._renderDetails(this._details)}
              </details>`
            : nothing
        }
        <div class="str-toolbar" part="actions">${this._button(m.turnOff, () => sync?.turnOff())}</div>`;
    }
    if (s.state === 'needsUserAction') {
      const phrase = s.action === 'recoveryPhrase';
      return html`<span>${m.actions[s.action]}</span>
        ${phrase ? this._phraseInput() : nothing}
        <div class="str-toolbar" part="actions">
          ${this._button(m.unlock, () => sync?.unlock(phrase ? this._phrase : undefined), true)}
          ${this._button(m.turnOff, () => sync?.turnOff())}
        </div>
        ${this._renderStores()}`;
    }
    if (s.state === 'vaultChanged') return this._renderVaultChanged(s);
    return html`<span class="str-message str-error" part="error">${s.message}</span>
      <div class="str-toolbar" part="actions">${this._button(m.retry, () => sync?.turnOn())}</div>`;
  }

  override render() {
    return html`<div class="body" part="container">
      <h3 class="str-title" part="title">${this._m.heading}</h3>
      ${this._renderState()}
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-post-sync': NostrPostSync;
  }
}
