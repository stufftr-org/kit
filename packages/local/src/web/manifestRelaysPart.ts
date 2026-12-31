/**
 * "Relays named by manifests" in <str-post-local> (#705): Allow all / Ask, and the answers per relay
 * as a tick list (ticked: connect)
 * (`@stufftr/local/browser`'s `manifestRelaysMode`, `relayAnswers`)
 */

import { html, nothing, type TemplateResult } from 'lit';
import '@stufftr/ui/web/segmented';
import '@stufftr/ui/web/tick-list';
import {
  type ManifestRelaysMode,
  manifestRelaysMode,
  relayAnswers,
  setManifestRelaysMode,
  setRelayAnswer,
} from '../browser/manifestRelays';
import type { ManifestRelaysMessages } from './manifestRelaysMessages';

/** The section; `failed` is called when storage refused a change */
export function manifestRelaysPart(m: ManifestRelaysMessages, failed: () => void): TemplateResult {
  const answers = Object.entries(relayAnswers());
  const done = (saved: boolean) => {
    if (!saved) failed();
  };
  return html`<section class="manifest-relays" part="container">
    <h3 class="str-title" part="title">${m.heading}</h3>
    <p class="str-hint" part="hint">${m.hint}</p>
    <str-segmented
      label=${m.mode}
      value=${manifestRelaysMode()}
      .options=${[{ value: 'allow', label: m.allow }, { value: 'ask', label: m.ask }]}
      @str-segmented-change=${(e: CustomEvent<{ value: ManifestRelaysMode }>) =>
        done(setManifestRelaysMode(e.detail.value))}
    ></str-segmented>
    ${
      answers.length > 0
        ? html`<str-tick-list
            exportparts="card, input"
            label=${m.answered}
            .items=${answers.map(([relay, answer]) => ({
              id: relay,
              label: relay,
              checked: answer === 'connect',
            }))}
            @change=${(e: CustomEvent<{ id: string; checked: boolean }>) =>
              done(setRelayAnswer(e.detail.id, e.detail.checked ? 'connect' : 'dont'))}
          ></str-tick-list>`
        : nothing
    }
  </section>`;
}
