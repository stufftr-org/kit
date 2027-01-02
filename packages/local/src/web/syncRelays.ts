/** The relays of the user's own storage in `<str-post-sync>`: add one of their own, take one out (#546) */

import { html, nothing, type TemplateResult } from 'lit';
import type { SyncRelay } from '../storageDetails';
import { relayHost } from './storageDetailsView';
import type { SyncMessages } from './syncMessages';

export interface SyncRelaysView {
  relays: readonly SyncRelay[];
  m: SyncMessages;
  /** A change is on its way: the signer may ask */
  isBusy: boolean;
  /** Why the last one failed */
  problem?: string;
  /** The user's choice: all of them */
  onChange: (relays: string[]) => Promise<boolean>;
}

const urls = (relays: readonly SyncRelay[]) => relays.map(({ url }) => url);

/** Beside a relay: takes it out, once another one has everything */
export const removeRelay = (
  relay: SyncRelay,
  { relays, m, isBusy, onChange }: SyncRelaysView
): TemplateResult | typeof nothing => {
  const others = relays.filter(({ url }) => url !== relay.url);
  if (others.length === 0) return nothing;
  const isSafe = others.some(({ hasAll }) => hasAll);
  return html`<div>
    <button
      type="button"
      class="str-button str-small"
      part="button"
      aria-label=${m.removeRelayOf(relayHost(relay.url))}
      ?disabled=${isBusy || !isSafe}
      @click=${() => onChange(urls(others))}
    >
      ${m.removeRelay}
    </button>
    ${isSafe ? nothing : html`<span class="note" part="hint">${m.removeRelayLater}</span>`}
  </div>`;
};

/** Under the relays: a field for another one */
export const addRelay = ({ relays, m, isBusy, problem, onChange }: SyncRelaysView) => {
  const add = async (event: SubmitEvent) => {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    const url = String(new FormData(form).get('relay') ?? '').trim();
    if (url && (await onChange([...urls(relays), url]))) form.reset();
  };
  return html`<form class="add-relay" @submit=${add}>
    <label part="label"
      >${m.addRelayLabel}
      <input
        class="str-input"
        part="input"
        name="relay"
        inputmode="url"
        autocomplete="off"
        placeholder="wss://"
        required
    /></label>
    <span class="note" part="hint">${m.addRelayHint}</span>
    ${problem ? html`<p class="str-message str-error" part="error" role="alert">${problem}</p>` : nothing}
    <div class="str-toolbar" part="actions">
      <button type="submit" class="str-button str-small" part="button" ?disabled=${isBusy}>
        ${m.addRelay}
      </button>
    </div>
  </form>`;
};
