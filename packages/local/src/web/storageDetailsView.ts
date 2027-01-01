/** What a synced storage uses: its code and size, and the relays that pass it on */

import { css, html, nothing, type TemplateResult } from 'lit';
import type { StorageDetails, SyncRelay } from '../storageDetails';
import type { StorageDetailsMessages } from './storageDetailsMessages';
import { bytesText } from './storageMessages';

export const relayHost = (url: string): string => url.replace(/^wss?:\/\//, '').replace(/\/$/, '');

export const storageDetailsStyles = css`
  .note {
    font-size: var(--str-text-sm);
    color: var(--str-color-on-surface-variant);
  }
  .details {
    display: grid;
    gap: var(--str-space-1);
    margin: var(--str-space-2) 0 0;
    overflow-wrap: anywhere;
  }
  .details dt {
    font-size: var(--str-text-sm);
    color: var(--str-color-on-surface-variant);
    margin-top: var(--str-space-2);
  }
  .details dd {
    margin: 0;
  }
  .details .note {
    display: block;
  }
`;

type Part = TemplateResult | typeof nothing;

/**
 * `keyRelays`: the Nostr relays with its key, where it is kept there (the user's own). `relayPart`:
 * more beside each of Evolu's relays; `relaysEnd`: under them
 */
export const storageDetailsView = (
  details: StorageDetails & { keyRelays?: string[] },
  m: StorageDetailsMessages,
  {
    relayPart,
    relaysEnd = nothing,
  }: { relayPart?: (relay: SyncRelay) => Part; relaysEnd?: Part } = {}
) => html`<dl class="details">
  <dt>${m.storage}</dt>
  <dd><code>${details.code}</code><span class="note" part="hint">${m.storageHint}</span>${
    details.bytes === undefined
      ? nothing
      : html`<span class="note" part="hint">${m.size(bytesText(details.bytes))}</span>`
  }</dd>
  <dt>${m.relays}</dt>
  ${details.relays.length === 0 ? html`<dd>${m.noRelays}</dd>` : nothing}
  ${details.relays.map((relay) => {
    const { url, status, error, upToDateSince: since } = relay;
    return html`<dd>
      ${relayHost(url)}
      <span class="note" part="hint"
        >${m.relayStatus(status, since === undefined ? undefined : new Date(since * 1000), error)}</span
      >${relayPart?.(relay) ?? nothing}
    </dd>`;
  })}
  ${relaysEnd === nothing ? nothing : html`<dd>${relaysEnd}</dd>`}
  ${
    details.keyRelays
      ? html`<dt>${m.keyRelays}</dt>
        ${details.keyRelays.map((url) => html`<dd>${relayHost(url)}</dd>`)}`
      : nothing
  }
</dl>`;
