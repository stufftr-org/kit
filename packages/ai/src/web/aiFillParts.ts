/** Parts of <str-ai-fill>'s dialog: plain templates, given what they show and what they do */

import { html, nothing } from 'lit';
import '@stufftr/ui/web/copy';
import type { AiFillMessages } from '../aiFillMessages';
import type { AiProvider, SuggestedLink, UnusedAnswer } from '../index';

const checkedOf = (e: Event): boolean => (e.target as HTMLInputElement).checked;
const textOf = (e: Event): string => (e.target as HTMLInputElement).value;

export const renderCheckbox = (label: string, on: boolean, onChange: (on: boolean) => void) =>
  html`<label class="str-checkbox">
    <input type="checkbox" .checked=${on} @change=${(e: Event) => onChange(checkedOf(e))} />
    ${label}
  </label>`;

/** "How do I get a key?", folded: the provider's steps and what the key is */
export const renderKeyHelp = (provider: AiProvider, m: AiFillMessages) =>
  html`<details class="key-help">
    <summary>${m.keyHelp}</summary>
    ${
      provider.keySteps?.length
        ? html`<ol>
            ${provider.keySteps.map((step) => html`<li>${step}</li>`)}
          </ol>`
        : html`<p>
            <a href=${provider.keyUrl} target="_blank" rel="noreferrer">${provider.keyUrl}</a>
          </p>`
    }
    <p>${m.keyHelpSafety(provider.name)}</p>
  </details>`;

/** The links to confirm, each to open and tick, with whose it is when they are of several */
export function renderLinks(
  links: readonly SuggestedLink[],
  ticked: ReadonlySet<string>,
  onTick: (link: string, on: boolean) => void,
  m: AiFillMessages
) {
  const isMixed = new Set(links.map((l) => l.name)).size > 1;
  return html`<h3 class="str-label">${m.linksHeading}</h3>
    <p class="str-hint">${m.linksHint}</p>
    ${links.map(
      ({ name, link, names, checked }) => html`<div class="link">
        <label class="str-checkbox">
          <input
            type="checkbox"
            aria-label=${link}
            .checked=${ticked.has(link)}
            @change=${(e: Event) => onTick(link, checkedOf(e))}
          />
        </label>
        <span>
          ${isMixed && name ? html`<strong>${name}</strong><br />` : nothing}
          <a href=${link} target="_blank" rel="noopener noreferrer">${link}</a>
          <span class="str-hint">${m.linkNote(names, checked)}</span>
        </span>
      </div>`
    )}`;
}

/** Another AI, without a key: the prompt to copy, and its answer to paste */
export const renderAnyAi = (
  { prompt, answer, isBusy }: { prompt: string; answer: string; isBusy: boolean },
  on: { open: () => void; answer: (text: string) => void; use: () => void },
  m: AiFillMessages
) =>
  html`<details
    class="any-ai"
    @toggle=${(e: Event) => (e.target as HTMLDetailsElement).open && on.open()}
  >
    <summary>${m.anyAi}</summary>
    <p class="str-hint">${m.anyAiHint}</p>
    <str-copy text=${prompt} label=${m.copyPrompt}></str-copy>
    <label class="str-field">
      <span class="str-label">${m.pastedAnswer}</span>
      <textarea
        class="str-input pasted"
        part="input"
        .value=${answer}
        @input=${(e: Event) => on.answer(textOf(e))}
      ></textarea>
    </label>
    <button
      type="button"
      class="str-button str-outlined"
      part="button"
      ?disabled=${isBusy || !answer.trim()}
      @click=${on.use}
    >
      ${m.useAnswer}
    </button>
  </details>`;

/** What it filled, for the user to check, and what it couldn't use */
export const renderFilled = (
  labels: readonly string[],
  unused: readonly UnusedAnswer[],
  onDone: () => void,
  m: AiFillMessages
) =>
  html`<div role="status">
      ${
        labels.length
          ? html`<h3 class="str-label">${m.filled}</h3>
            <ul class="filled">
              ${labels.map((label) => html`<li>${label}</li>`)}
            </ul>
            <p class="str-hint">${m.filledHint}</p>`
          : html`<p class="str-message">${m.filledNone}</p>`
      }
      ${
        unused.length
          ? html`<p class="str-message str-warning">
              ${m.unused(unused.map(({ label, text }) => `${label} (${text})`))}
            </p>`
          : nothing
      }
    </div>
    <div class="row">
      <button type="button" class="str-button str-filled" part="button primary" @click=${onDone}>
        ${m.done}
      </button>
    </div>`;
