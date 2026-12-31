/**
 * <str-post-local>: everything kept on this device, in one place (#485): the outbox queue and
 * storage, sync and relay health when the app turned them on (`runningParts`), where values are
 * kept (`<str-kept-settings>`), a backup file (`<str-post-backup>`) and the relays named by pages (#705; `relaysMessages`).
 * Parts: `container`, and those of the elements inside.
 */

import { strExportParts } from '@stufftr/ui';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { css, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { onManifestRelaysChange } from '../browser/manifestRelays';
import './backupElement';
import './keep';
import {
  DEFAULT_MANIFEST_RELAYS_MESSAGES,
  type ManifestRelaysMessages,
} from './manifestRelaysMessages';
import { manifestRelaysPart } from './manifestRelaysPart';
import './outboxElement';
import './relayHealthElement';
import './storageElement';
import './syncElement';
import { onRunningPartsChange, runningParts } from '../browser/running';

/** What it can show: `relays` is the relay check and the relays named by pages */
export type LocalPart = 'outbox' | 'sync' | 'relays' | 'storage' | 'kept' | 'backup';

@customElement('str-post-local')
export class NostrPostLocal extends StrElement {
  static override styles = [
    ...strStyles,
    css`
      .sections {
        display: grid;
        gap: var(--str-space-6);
      }
      .manifest-relays {
        display: grid;
        gap: var(--str-space-3);
      }
      .manifest-relays > * {
        margin: 0;
      }
    `,
  ];

  /** Leaves out drafts' Edit: no composer here opens them */
  @property({ type: Boolean, attribute: 'no-edit' }) noEdit = false;

  /** Only these parts (#1015); default all */
  @property({ attribute: false }) parts?: readonly LocalPart[];

  /** Text of "Relays named by manifests" (#705) */
  @property({ attribute: false }) relaysMessages?: Partial<ManifestRelaysMessages>;

  /** Storage refused a change of the relays setting */
  @state() _relaysFailed = false;
  _stop?: () => void;
  _relaysStop?: () => void;

  override connectedCallback(): void {
    super.connectedCallback();
    this._stop = onRunningPartsChange(() => this.requestUpdate());
    this._relaysStop = onManifestRelaysChange(() => {
      this._relaysFailed = false;
      this.requestUpdate();
    });
  }

  override disconnectedCallback(): void {
    this._stop?.();
    this._relaysStop?.();
    super.disconnectedCallback();
  }

  override render() {
    const { cache, sync } = runningParts();
    const shows = (part: LocalPart) => this.parts?.includes(part) ?? true;
    const relays = { ...DEFAULT_MANIFEST_RELAYS_MESSAGES, ...this.relaysMessages };
    return html`<div class="sections" part="container">
      ${shows('outbox') ? html`<str-post-outbox exportparts=${strExportParts} ?no-edit=${this.noEdit}></str-post-outbox>` : nothing}
      ${sync && shows('sync') ? html`<str-post-sync exportparts=${strExportParts} .sync=${sync}></str-post-sync>` : nothing}
      ${shows('storage') ? html`<str-post-storage exportparts=${strExportParts} .cache=${cache}></str-post-storage>` : nothing}
      ${
        cache && shows('relays')
          ? html`<str-post-relay-health
              exportparts=${strExportParts}
              show-status
              .store=${cache.store}
            ></str-post-relay-health>`
          : nothing
      }
      ${shows('kept') ? html`<str-kept-settings exportparts=${strExportParts}></str-kept-settings>` : nothing}
      ${shows('backup') ? html`<section><str-post-backup exportparts=${strExportParts}></str-post-backup></section>` : nothing}
      ${
        shows('relays')
          ? manifestRelaysPart(relays, () => {
              this._relaysFailed = true;
            })
          : nothing
      }
      ${this._relaysFailed ? html`<p class="str-message str-error" part="error">${relays.notSaved}</p>` : nothing}
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-post-local': NostrPostLocal;
  }
}
