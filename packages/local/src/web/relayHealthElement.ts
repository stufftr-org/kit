/**
 * @stufftr/local/web - <str-post-relay-health>: the notice when the user's relays dropped
 * some of their events (#454)
 *
 * With `.store` (the offline cache, `startOfflineCache().store`) it checks the signed-in user's
 * events on their relays when a check is due (once a day, `healthCheckDue`) and the connection
 * allows it (not on mobile data or with data saving on), or when the user asks (`check()`, the
 * "Check now" button with `show-status`); or it shows a given `.report`. Dismissed notices stay
 * dismissed until something else goes missing; "Stop checking this relay" leaves a relay out.
 * Per relay that dropped events: "Send them again" (back to that relay, after reading every relay
 * so nothing newer is overwritten; profiles, follow lists and relay lists only when ticked), "Use
 * another relay" (fires `relay-health-other` with `{ relay, missing }`: the app picks a relay and
 * can call `planReupload(report, { relays })`), and a link to `relay-page` (e.g. a paid relay's
 * page). It never picks or pays for a relay.
 */

import { knownPublicKey, onKnownPublicKeyChange, type SignedEvent } from '@stufftr/signer';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { mayDownload } from '../browser/connection';
import { isDismissed, missingKey, readPrefs, savePrefs } from '../browser/relayHealthPrefs';
import type { CacheStore } from '../cacheStore';
import {
  type HealthReport,
  healthCheckDue,
  ownWriteRelays,
  type RelayReport,
  runRelayHealth,
} from '../relayHealth';
import { planReupload, type ReuploadPlan, reupload } from '../reupload';
import { DEFAULT_RELAY_HEALTH_MESSAGES, type RelayHealthMessages } from './relayHealthMessages';
import { relayHealthStyles } from './relayHealthStyles';

/** Detail of `relay-health-other` */
export interface RelayHealthOtherDetail {
  relay: string;
  missing: SignedEvent[];
}

/** What one relay's row is doing */
type RowState =
  | { step: 'idle' }
  | { step: 'busy' }
  | { step: 'choose'; plan: ReuploadPlan }
  | { step: 'done'; text: string };

@customElement('str-post-relay-health')
export class NostrPostRelayHealth extends StrElement {
  static override styles = [...strStyles, relayHealthStyles];

  /** The offline cache holding the user's events; checks run when due */
  @property({ attribute: false }) store?: CacheStore;
  /** A report to show (instead of, or after, a check) */
  @property({ attribute: false }) report?: HealthReport;
  /** Whose events; default the signed-in user (`knownPublicKey`) */
  @property() pubkey?: string;
  /** Page offering relays (e.g. a paid relay's), linked as "Find a relay" */
  @property({ attribute: 'relay-page' }) relayPage?: string;
  /** Seconds between checks it runs on its own; default once a day */
  @property({ type: Number }) every?: number;
  /** Shows the last check and "Check now", also when nothing is missing */
  @property({ type: Boolean, attribute: 'show-status' }) showStatus = false;
  /** Also checks the events the user's events point to (an event they answered) */
  @property({ type: Boolean }) referenced = false;
  /** Overrides of DEFAULT_RELAY_HEALTH_MESSAGES (e.g. translations) */
  @property({ type: Object, attribute: false }) messages: Partial<RelayHealthMessages> = {};

  @state() _rows = new Map<string, RowState>();
  @state() _checking = false;
  /** The user's write relays, named with `show-status` */
  @state() _relays: readonly string[] = [];
  _stopKnown?: () => void;
  /** Bumped when the remembered preferences change, so the view reads them again */
  @state() _prefsVersion = 0;

  get _m(): RelayHealthMessages {
    return { ...DEFAULT_RELAY_HEALTH_MESSAGES, ...this.messages };
  }

  override connectedCallback(): void {
    super.connectedCallback();
    void this._checkIfDue();
    this._stopKnown = onKnownPublicKeyChange(() => void this._loadRelays());
  }

  override disconnectedCallback(): void {
    this._stopKnown?.();
    super.disconnectedCallback();
  }

  override updated(changed: Map<string, unknown>): void {
    if (changed.has('store') || changed.has('pubkey')) void this._loadRelays();
  }

  async _loadRelays(): Promise<void> {
    const pubkey = this._pubkey;
    if (!this.showStatus || !this.store) return;
    this._relays = pubkey ? await ownWriteRelays(this.store, pubkey).catch(() => []) : [];
  }

  get _pubkey(): string | undefined {
    return this.pubkey ?? knownPublicKey();
  }

  async _checkIfDue(): Promise<void> {
    const pubkey = this._pubkey;
    if (!this.store || !pubkey) return;
    const now = Math.floor(Date.now() / 1000);
    if (!healthCheckDue(readPrefs(pubkey).lastCheck, now, this.every) || !mayDownload()) return;
    await this.check();
  }

  /** Checks now, on any connection (the user asked) */
  async check(): Promise<void> {
    const pubkey = this._pubkey;
    if (!this.store || !pubkey || this._checking) return;
    this._checking = true;
    const prefs = readPrefs(pubkey);
    try {
      const relays = (await ownWriteRelays(this.store, pubkey)).filter(
        (r) => !prefs.muted.includes(r)
      );
      this.report = await runRelayHealth(this.store, pubkey, {
        relays,
        since: prefs.lastCheck,
        referenced: this.referenced,
      });
      savePrefs(pubkey, { ...readPrefs(pubkey), lastCheck: this.report.checkedAt });
      this._rows = new Map();
    } catch {
      // nothing known: the notice stays as it was
    } finally {
      this._checking = false;
    }
  }

  _remember(change: (prefs: ReturnType<typeof readPrefs>) => ReturnType<typeof readPrefs>): void {
    const pubkey = this._pubkey;
    if (!pubkey) return;
    savePrefs(pubkey, change(readPrefs(pubkey)));
    this._prefsVersion++;
  }

  _dismiss(report: RelayReport): void {
    this._remember((p) => ({
      ...p,
      dismissed: { ...p.dismissed, [report.relay]: missingKey(report) },
    }));
  }

  _mute(report: RelayReport): void {
    this._remember((p) => ({ ...p, muted: [...new Set([...p.muted, report.relay])] }));
  }

  _setRow(relay: string, row: RowState): void {
    this._rows = new Map(this._rows).set(relay, row);
  }

  _reportFor(relay: string): HealthReport | undefined {
    const row = this.report?.relays.find((r) => r.relay === relay);
    return row && this.report ? { ...this.report, relays: [row] } : undefined;
  }

  async _sendAgain(relay: string): Promise<void> {
    const report = this._reportFor(relay);
    if (!report) return;
    this._setRow(relay, { step: 'busy' });
    const plan = await planReupload(report);
    const optional = plan.items.some((_, i) => !plan.ticked[i] && plan.states[i] === 'none');
    if (optional) this._setRow(relay, { step: 'choose', plan });
    else await this._send(relay, plan);
  }

  async _send(relay: string, plan: ReuploadPlan): Promise<void> {
    this._setRow(relay, { step: 'busy' });
    const results = await reupload(plan);
    const sent = new Set(results.filter((r) => r.status !== 'failed').map((r) => r.eventId)).size;
    const failed = new Set(results.filter((r) => r.status === 'failed').map((r) => r.eventId)).size;
    const newer = plan.states.filter((s) => s === 'newer').length;
    const m = this._m;
    const text = [m.sent(sent, failed), newer ? m.skippedNewer(newer) : ''].join(' ').trim();
    this._setRow(relay, { step: 'done', text });
  }

  _toggle(relay: string, plan: ReuploadPlan, index: number, on: boolean): void {
    const ticked = plan.ticked.map((t, i) => (i === index ? on : t));
    this._setRow(relay, { step: 'choose', plan: { ...plan, ticked } });
  }

  _otherRelay(report: RelayReport): void {
    this.dispatchEvent(
      new CustomEvent<RelayHealthOtherDetail>('relay-health-other', {
        detail: { relay: report.relay, missing: report.missing },
        bubbles: true,
        composed: true,
      })
    );
  }

  _renderChoose(relay: string, plan: ReuploadPlan) {
    const m = this._m;
    return html`<div class="optional" part="content">
      <span>${m.optionalHeading}</span>
      ${plan.items.map((item, i) =>
        item.kind !== 'other' && plan.states[i] === 'none'
          ? html`<label part="label"
              ><input
                type="checkbox"
                .checked=${plan.ticked[i] ?? false}
                @change=${(e: Event) =>
                  this._toggle(relay, plan, i, (e.target as HTMLInputElement).checked)}
              />${m.kinds[item.kind]}</label
            >`
          : nothing
      )}
      <div class="str-toolbar" part="actions">
        <button
          class="str-button str-filled str-small"
          part="button primary"
          @click=${() => this._send(relay, plan)}
        >
          ${m.confirm}
        </button>
      </div>
    </div>`;
  }

  _renderActions(report: RelayReport) {
    const m = this._m;
    return html`<div class="str-toolbar" part="actions">
      <button
        class="str-button str-filled str-small"
        part="button primary"
        @click=${() => this._sendAgain(report.relay)}
      >
        ${m.sendAgain}
      </button>
      <button class="str-button str-small" part="button" @click=${() => this._otherRelay(report)}>
        ${m.otherRelay}
      </button>
      ${
        this.relayPage
          ? html`<a
              class="str-button str-text str-small"
              part="button"
              href=${this.relayPage}
              target="_blank"
              rel="noopener"
              >${m.findRelay}</a
            >`
          : nothing
      }
      <button class="str-button str-text str-small" part="button" @click=${() => this._dismiss(report)}>
        ${m.dismiss}
      </button>
      <button class="str-button str-text str-small" part="button" @click=${() => this._mute(report)}>
        ${m.mute}
      </button>
    </div>`;
  }

  _renderRelay(report: RelayReport) {
    const m = this._m;
    const row = this._rows.get(report.relay) ?? { step: 'idle' };
    return html`<div class="relay str-message str-warning" part="card">
      <span part="title">${m.dropped(report.relay, report.missing.length)}</span>
      ${row.step === 'idle' ? this._renderActions(report) : nothing}
      ${row.step === 'busy' ? html`<span part="hint">${m.sending}</span>` : nothing}
      ${row.step === 'choose' ? this._renderChoose(report.relay, row.plan) : nothing}
      ${row.step === 'done' ? html`<span part="hint">${row.text}</span>` : nothing}
    </div>`;
  }

  _found(relay: string): 'all' | 'some' | 'noAnswer' | undefined {
    const report = this.report?.relays.find((r) => r.relay === relay);
    if (!report) return undefined;
    if (!report.answered) return 'noAnswer';
    return report.missing.length > 0 ? 'some' : 'all';
  }

  _renderRelays() {
    if (this._relays.length === 0) return nothing;
    return html`<div part="content">
      <span class="note" part="hint">${this._m.yourRelays}</span>
      ${this._relays.map(
        (relay) => html`<div>
          ${relay.replace(/^wss?:\/\//, '').replace(/\/$/, '')}
          <span class="note" part="hint">${this._m.relayFound(this._found(relay))}</span>
        </div>`
      )}
    </div>`;
  }

  _renderStatus(prefs: ReturnType<typeof readPrefs>) {
    const m = this._m;
    const last = prefs.lastCheck ? new Date(prefs.lastCheck * 1000) : undefined;
    return html`<div class="status str-toolbar" part="header">
      <span class="note" part="hint">${this._checking ? m.checking : m.lastChecked(last)}</span>
      <button
        class="str-button str-text str-small"
        part="button"
        ?disabled=${this._checking || !this.store}
        @click=${() => this.check()}
      >
        ${m.checkNow}
      </button>
    </div>`;
  }

  override render() {
    const pubkey = this._pubkey;
    const prefs = pubkey ? readPrefs(pubkey) : { dismissed: {}, muted: [] };
    void this._prefsVersion;
    const dropped = (this.report?.relays ?? []).filter(
      (r) =>
        r.answered &&
        r.missing.length > 0 &&
        !prefs.muted.includes(r.relay) &&
        !isDismissed(prefs, r)
    );
    if (dropped.length === 0 && !this.showStatus) return nothing;
    return html`<div part="container">
      ${this.showStatus ? [this._renderRelays(), this._renderStatus(prefs)] : nothing}
      ${dropped.map((r) => this._renderRelay(r))}
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-post-relay-health': NostrPostRelayHealth;
  }
}
