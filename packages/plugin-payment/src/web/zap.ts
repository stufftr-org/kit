/**
 * <str-zap>: a button to zap a post (`.event`), or what `to` names (an npub or nprofile for a person,
 * an naddr for a page), and who zapped it with how much (#124). `panel`: without the button, what its
 * dialog has. Nothing is loaded until it's opened: reading zaps asks the payee's Lightning service.
 * One's own posts have the zaps only. Parts: `button`, `card`, `input`, `list`, `avatar`.
 */

import { pictureUrl } from '@stufftr/core/helpers/url';
import type { DisplayableEvent } from '@stufftr/core/nostr/event';
import { encodeNpub } from '@stufftr/core/nostr/nip19';
import { profileName } from '@stufftr/plugin-profile';
import type { Result } from '@stufftr/plugins/types';
import {
  fetchProfiles,
  getCachedProfile,
  knownPublicKey,
  onKnownPublicKeyChange,
} from '@stufftr/signer';
import { avatar, StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/dialog-button';
import { html, nothing, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type { LightningError } from '../lightningError';
import { defaultPayDeps, type PayDeps } from '../pay';
import { fetchZaps, type Zap, type ZapTarget, zapTargetFrom, zapTargetOf, zapTotal } from '../zaps';
import './lightning';
import { DEFAULT_ZAP_MESSAGES, type ZapMessages } from './zapMessages';
import { zapStyles } from './zapStyles';

@customElement('str-zap')
export class StrZap extends StrElement {
  static override styles = [...strStyles, zapStyles];

  /** The post to zap */
  @property({ attribute: false }) event?: DisplayableEvent;
  /** Else whom or what: `npub1…`, `nprofile1…` or `naddr1…` */
  @property() to = '';
  /** Shows what the button opens, without the button */
  @property({ type: Boolean, reflect: true }) panel = false;
  @property({ attribute: false }) messages: Partial<ZapMessages> = {};
  /** Requests, profiles, relays and signing; `@stufftr/signer`'s by default */
  @property({ attribute: false }) deps?: PayDeps;

  @state() _zaps?: Result<Zap[], LightningError>;
  @state() _open = false;

  _stop?: () => void;

  get _target(): ZapTarget | undefined {
    return this.event ? zapTargetOf(this.event) : zapTargetFrom(this.to);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this._stop = onKnownPublicKeyChange(() => this.requestUpdate());
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this._stop?.();
  }

  override willUpdate(changed: PropertyValues): void {
    if (!['event', 'to', 'panel'].some((name) => changed.has(name))) return;
    this._zaps = undefined;
    if (this.panel || this._open) void this._read();
  }

  async _read(): Promise<void> {
    this._open = true;
    const target = this._target;
    if (!target) return;
    const { recipient, address, eventId } = target;
    const zaps = await fetchZaps(target, this.deps ?? defaultPayDeps());
    const now = this._target;
    const same = now?.recipient === recipient && now.address === address && now.eventId === eventId;
    if (!same) return;
    this._zaps = zaps;
    if (!zaps.success) return;
    await fetchProfiles(zaps.data.map(({ payer }) => payer)).catch(() => {});
    this.requestUpdate();
  }

  _list(m: ZapMessages) {
    const zaps = this._zaps;
    if (!zaps) return html`<p class="str-hint" role="status">${m.loadingZaps}</p>`;
    // <str-lightning> says it above; one's own posts don't have it
    if (!zaps.success)
      return this._own
        ? html`<p class="str-hint" role="status">${zaps.error.message}</p>`
        : nothing;
    if (zaps.data.length === 0) return html`<p class="str-hint" role="status">${m.noZaps}</p>`;
    return html`<div class="total" role="status">
        ${m.zapsTotal(zaps.data.length, zapTotal(zaps.data))}
      </div>
      <ul class="zaps" part="list">
        ${zaps.data.map(({ payer, sats, comment }) => {
          const profile = getCachedProfile(payer);
          const name = profileName(payer, profile);
          return html`<li>
            ${avatar(name, pictureUrl(profile?.picture))}
            <div class="who">
              <div>${name}</div>
              ${comment ? html`<div class="str-hint">${comment}</div>` : nothing}
            </div>
            <span class="sats">${m.sats(sats)}</span>
          </li>`;
        })}
      </ul>`;
  }

  get _own(): boolean {
    return this._target?.recipient === knownPublicKey();
  }

  _content(target: ZapTarget, m: ZapMessages) {
    return html`<div class="zap">
      ${
        this._own
          ? nothing
          : html`<str-lightning
              exportparts="card, button, input"
              .target=${encodeNpub(target.recipient) ?? ''}
              .address=${target.address}
              .eventId=${target.eventId}
              .eventKind=${target.kind}
              .messages=${this.messages}
              .deps=${this.deps}
              @str-zapped=${() => void this._read()}
            ></str-lightning>`
      }
      ${this._list(m)}
    </div>`;
  }

  override render() {
    const target = this._target;
    if (!target) return nothing;
    const m = { ...DEFAULT_ZAP_MESSAGES, ...this.messages };
    if (this.panel) return this._content(target, m);
    return html`<str-dialog-button
      label=${m.zap}
      exportparts="button"
      @str-open=${() => void this._read()}
    >
      ${this._open ? this._content(target, m) : nothing}
    </str-dialog-button>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-zap': StrZap;
  }
}
