/**
 * <str-relays-ask>: asks the reader about relays named by a page (`<str-render>`) or by the link to
 * one that wasn't found (`<str-dashboard>`, `<str-post>`), as a tick list with one button
 * remembering all of them: ticked ones to connect, the others not (#705). Shows only those not
 * answered on this device nor listed by the site; nothing when none are left. Fires
 * `str-relays-answered` when fewer are left to ask about, answered here or elsewhere. Internal.
 * Parts: `card`, `input`, `button`.
 */

import {
  namedRelaysOnDevice,
  onManifestRelaysChange,
  setRelayAnswers,
} from '@stufftr/local/browser';
import { StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/tick-list';
import { css, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { siteRelays } from './siteRelays';

export const RELAYS_ANSWERED_EVENT = 'str-relays-answered';

@customElement('str-relays-ask')
export class StrRelaysAsk extends StrElement {
  static override styles = [
    ...strStyles,
    css`
      .ask {
        display: flex;
        align-items: flex-start;
        flex-direction: column;
        gap: var(--str-space-2);
      }
    `,
  ];

  /** The relays named (not `relays`: that property is what a site lists, `siteRelays`) */
  @property({ attribute: false }) named: readonly string[] = [];
  @property() label = '';
  /** The button's text */
  @property() remember = '';
  /** Those ticked so far */
  @state() _ticked: ReadonlySet<string> = new Set();
  _stop?: () => void;
  _shown: readonly string[] = [];

  /** Those to ask about now */
  get _unanswered(): readonly string[] {
    return namedRelaysOnDevice(this.named, siteRelays(this)).ask;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this._stop = onManifestRelaysChange(() => {
      const answered = this._unanswered.length < this._shown.length;
      this.requestUpdate();
      if (answered) this.dispatchEvent(new CustomEvent(RELAYS_ANSWERED_EVENT));
    });
  }

  override disconnectedCallback(): void {
    this._stop?.();
    super.disconnectedCallback();
  }

  _tick(relay: string, on: boolean): void {
    this._ticked = new Set(
      [...this._ticked].filter((url) => url !== relay).concat(on ? relay : [])
    );
  }

  _remember(): void {
    setRelayAnswers(
      Object.fromEntries(
        this._shown.map((relay) => [relay, this._ticked.has(relay) ? 'connect' : 'dont'])
      )
    );
  }

  override render() {
    this._shown = this._unanswered;
    if (this._shown.length === 0) return nothing;
    return html`<div class="ask" role="status">
      <str-tick-list
        exportparts="card, input"
        label=${this.label}
        .items=${this._shown.map((relay) => ({ id: relay, label: relay, checked: this._ticked.has(relay) }))}
        @change=${(e: CustomEvent<{ id: string; checked: boolean }>) =>
          this._tick(e.detail.id, e.detail.checked)}
      ></str-tick-list>
      <button class="str-button str-tonal" part="button" @click=${this._remember}>
        ${this.remember}
      </button>
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-relays-ask': StrRelaysAsk;
  }
}
