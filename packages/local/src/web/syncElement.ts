/**
 * @stufftr/local/web/sync - <str-post-sync>: syncing drafts and settings between the user's
 * devices (#466). Shows where sync is and asks what evolustr needs from the user: turn it on,
 * confirm the first time on a device, unlock (signer, passkey or recovery phrase), and the
 * choices when the vault on the relays changed. Lists the parts of what syncs (with "Kept
 * settings", what components keep in `private`), each switchable, and adds a
 * `<str-keep-prompt>` to the page if there is none, for the question whether kept settings move
 * when sync becomes active (#713). Give it `.sync` from `startEvolustrSync()`
 * (`@stufftr/local/evolustr`).
 */

import { StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/segmented';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type { EvolustrSync, SyncDetails, SyncState, VaultChoice } from '../evolustr/syncTypes';
import { ensureKeepPrompt } from './keep';
import { bytesText } from './storageMessages';
import { DEFAULT_SYNC_MESSAGES, type SyncMessages } from './syncMessages';
import { syncStyles } from './syncStyles';

const relayHost = (url: string): string => url.replace(/^wss?:\/\//, '').replace(/\/$/, '');

@customElement('str-post-sync')
export class NostrPostSync extends StrElement {
  static override styles = [...strStyles, syncStyles];

  /** The sync from `startEvolustrSync()` */
  @property({ attribute: false }) sync?: EvolustrSync;
  /** Overrides of DEFAULT_SYNC_MESSAGES (e.g. translations) */
  @property({ type: Object, attribute: false }) messages: Partial<SyncMessages> = {};

  @state() _state: SyncState = { state: 'off' };
  @state() _phrase = '';
  @state() _secrets: Array<{ name: string; label: string; synced: boolean }> = [];
  /** "Start over" was pressed: its warning and confirmation show */
  @state() _confirmStartNew = false;
  @state() _details?: SyncDetails;
  _unsubscribe?: () => void;

  get _m(): SyncMessages {
    return { ...DEFAULT_SYNC_MESSAGES, ...this.messages };
  }

  override connectedCallback(): void {
    super.connectedCallback();
    // When sync becomes active, the user is asked whether kept settings move (#713)
    ensureKeepPrompt();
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
      void this._loadSecrets();
      void this._loadDetails();
    });
    const stopDetails = this.sync.onDetails(() => void this._loadDetails());
    this._unsubscribe = () => {
      stopState();
      stopDetails();
    };
    void this._loadSecrets();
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

  /** The parts of what syncs, each switchable, when the app has more than one or any is off */
  _renderParts() {
    const parts = this.sync?.parts() ?? [];
    if (parts.length < 2 && parts.every((p) => p.on)) return nothing;
    return html`<fieldset class="parts" part="content">
      <legend class="note" part="hint">${this._m.partsHeading}</legend>
      ${parts.map(
        (p) => html`<label class="str-checkbox" part="label"
          ><input
            type="checkbox"
            .checked=${p.on}
            @change=${async (e: Event) => {
              await this.sync?.setPart(p.name, (e.target as HTMLInputElement).checked);
              await this._loadSecrets();
              this.requestUpdate();
            }}
          />${p.label}</label
        >`
      )}
    </fieldset>`;
  }

  async _loadDetails(): Promise<void> {
    this._details = await this.sync?.details().catch(() => undefined);
  }

  /** Whether the devices share one storage, and the relays between them */
  _renderDetails() {
    const m = this._m;
    const details = this._details;
    if (!details) return nothing;
    return html`<details part="content">
      <summary part="label">${m.details}</summary>
      <dl class="details">
        <dt>${m.storage}</dt>
        <dd><code>${details.code}</code><span class="note" part="hint">${m.storageHint}</span>${
          details.bytes === undefined
            ? nothing
            : html`<span class="note" part="hint">${m.size(bytesText(details.bytes))}</span>`
        }</dd>
        <dt>${m.relays}</dt>
        ${details.relays.length === 0 ? html`<dd>${m.noRelays}</dd>` : nothing}
        ${details.relays.map(
          ({ url, status, error, upToDateSince: since }) => html`<dd>
            ${relayHost(url)}
            <span class="note" part="hint"
              >${m.relayStatus(status, since === undefined ? undefined : new Date(since * 1000), error)}</span
            >
          </dd>`
        )}
        <dt>${m.keyRelays}</dt>
        ${details.keyRelays.map((url) => html`<dd>${relayHost(url)}</dd>`)}
      </dl>
    </details>`;
  }

  async _loadSecrets(): Promise<void> {
    this._secrets = this.sync ? await this.sync.secrets().catch(() => []) : [];
  }

  /** Secret settings (API keys, passwords): each synced or kept on this device, with a warning */
  _renderSecrets(strong: boolean) {
    if (this._secrets.length === 0) return nothing;
    const m = this._m;
    const options = [
      { value: 'device', label: m.thisDevice },
      { value: 'all', label: m.allDevices },
    ];
    return html`<fieldset class="parts" part="content">
      <legend class="note" part="hint">${m.secretsHeading}</legend>
      <span class="str-message str-warning" part="hint">${m.secretsWarning(strong)}</span>
      ${this._secrets.map(
        (s) => html`<div class="secret">
          <span>${s.label}</span>
          <str-segmented
            exportparts="button"
            label=${s.label}
            .options=${options}
            value=${s.synced ? 'all' : 'device'}
            @str-segmented-change=${async (e: CustomEvent<{ value: string }>) => {
              await this.sync?.setSynced(s.name, e.detail.value === 'all');
              await this._loadSecrets();
            }}
          ></str-segmented>
        </div>`
      )}
    </fieldset>`;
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
    const relays = this._details?.relays ?? [];
    if (relays.length === 0 || relays.some((r) => r.status !== 'Error')) {
      return html`<span>${this._m.ready(strong)}</span>`;
    }
    const isFull = relays.every((r) => r.error === 'ProtocolQuotaError');
    return html`<span class="str-message str-error" part="error">${this._m.notPassed(isFull)}</span>`;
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
    if (s.state === 'signedOut') return html`<span class="note" part="hint">${m.signedOut}</span>`;
    if (s.state === 'ready') {
      return html`${this._renderReady(s.status?.level === 'strong')}
        <span class="note" part="hint">${m.notBackup}</span>
        ${this._renderParts()} ${this._renderSecrets(s.status?.level === 'strong')}
        ${this._renderDetails()}
        <div class="str-toolbar" part="actions">${this._button(m.turnOff, () => sync?.turnOff())}</div>`;
    }
    if (s.state === 'needsUserAction') {
      const phrase = s.action === 'recoveryPhrase';
      return html`<span>${m.actions[s.action]}</span>
        ${phrase ? this._phraseInput() : nothing}
        <div class="str-toolbar" part="actions">
          ${this._button(m.unlock, () => sync?.unlock(phrase ? this._phrase : undefined), true)}
        </div>`;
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
