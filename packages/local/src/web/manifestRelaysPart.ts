/**
 * "Relays named by pages" in <str-post-local> (#705): Allow all / Ask, and the answers per relay
 * (`@stufftr/local/browser`'s `manifestRelaysMode`, `relayAnswers`)
 */

import { html, nothing, type TemplateResult } from 'lit';
import '@stufftr/ui/web/segmented';
import {
  type ManifestRelaysMode,
  manifestRelaysMode,
  type RelayAnswer,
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
        ? html`<p class="str-label" part="label">${m.answered}</p>
            <ul>
              ${answers.map(
                ([relay, answer]) => html`<li class="str-list-item" part="card">
                  <span class="label" part="label">${relay}</span>
                  <str-segmented
                    label=${relay}
                    value=${answer}
                    .options=${[
                      { value: 'connect', label: m.connect },
                      { value: 'dont', label: m.dont },
                    ]}
                    @str-segmented-change=${(e: CustomEvent<{ value: RelayAnswer }>) =>
                      done(setRelayAnswer(relay, e.detail.value))}
                  ></str-segmented>
                  <button
                    class="str-button str-text"
                    part="button"
                    @click=${() => done(setRelayAnswer(relay))}
                  >
                    ${m.forget}
                  </button>
                </li>`
              )}
            </ul>`
        : nothing
    }
  </section>`;
}
