/** Parts of <str-ai-fill>'s dialog: plain templates, given what they show and what they do */

import { html, nothing } from 'lit';
import '@stufftr/ui/web/copy';
import type { AiFillMessages } from '../aiFillMessages';
import { valueText } from '../improve';
import { type AiProvider, aiProviders, type SuggestedLink, type UnusedAnswer } from '../index';

import { inputValue, type Offered, withTick } from './fillable';

const checkedOf = (e: Event): boolean => (e.target as HTMLInputElement).checked;
const textOf = (e: Event): string => (e.target as HTMLInputElement).value;

export const renderCheckbox = (label: string, on: boolean, onChange: (on: boolean) => void) =>
  html`<label class="str-checkbox">
    <input type="checkbox" .checked=${on} @change=${(e: Event) => onChange(checkedOf(e))} />
    ${label}
  </label>`;

/** "How do I get a key?", folded: the provider's steps and what the key is */
const renderKeyHelp = (provider: AiProvider, m: AiFillMessages) =>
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

/** Which AI, where there are several */
export const renderProviders = (
  picked: string,
  onPick: (id: string) => void,
  m: AiFillMessages
) => {
  const providers = aiProviders();
  if (providers.length < 2) return nothing;
  return html`<label class="str-field">
    <span class="str-label">${m.provider}</span>
    <select class="str-input" part="input" @change=${(e: Event) => onPick(inputValue(e))}>
      ${providers.map(
        ({ id, name }) => html`<option value=${id} ?selected=${id === picked}>${name}</option>`
      )}
    </select>
  </label>`;
};

/** The user's key for the AI, with where and how to get one */
export const renderKey = (
  provider: AiProvider,
  key: string,
  onKey: (key: string) => void,
  m: AiFillMessages
) =>
  html`<label class="str-field">
      <span class="str-label">${provider.keyLabel}</span>
      <input
        class="str-input str-secret"
        part="input"
        type="text"
        autocomplete="off"
        autocapitalize="off"
        spellcheck="false"
        .value=${key}
        @input=${(e: Event) => onKey(inputValue(e))}
      />
      <span class="str-hint">
        <a href=${provider.keyUrl} target="_blank" rel="noreferrer">${provider.keyUrl}</a>
        ${provider.note ?? ''}
      </span>
    </label>
    ${renderKeyHelp(provider, m)}`;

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

const renderValue = (label: string, value: string) =>
  html`<p class="str-hint">${label}</p>
    <p class="value">${value}</p>`;

/** Better values, each with what the form has, to compare and tick */
export const renderSuggestions = (
  offered: Offered | undefined,
  text: { heading: string; hint: string },
  on: { change: (offered?: Offered) => void; take: (offered: Offered) => void },
  m: AiFillMessages
) => {
  if (!offered) return nothing;
  const { suggestions, ticked } = offered;
  const tick = (id: string, isOn: boolean) =>
    on.change({ suggestions, ticked: withTick(ticked, id, isOn) });
  return html`<section class="suggestions">
    <h3 class="str-label">${text.heading}</h3>
    <p class="str-hint">${text.hint}</p>
    ${suggestions.map(({ id, label, current, suggested, pubkey }) => {
      const now = valueText(current);
      return html`<div class="suggestion">
        ${renderCheckbox(label, ticked.has(id), (isOn) => tick(id, isOn))}
        ${now ? renderValue(m.now, now) : nothing}
        ${renderValue(pubkey ? m.suggestedBy(`${pubkey.slice(0, 8)}…`) : m.suggested, valueText(suggested))}
      </div>`;
    })}
    <button
      type="button"
      class="str-button str-tonal"
      part="button"
      ?disabled=${ticked.size === 0}
      @click=${() => {
        on.take(offered);
        on.change(undefined);
      }}
    >
      ${m.useTicked}
    </button>
  </section>`;
};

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

/** What it couldn't use: not found, not fitting its field, without a field */
const renderUnused = (unused: readonly UnusedAnswer[], m: AiFillMessages) => {
  const texts = (answers: readonly UnusedAnswer[]) =>
    answers.map((a) => `${a.label} (${a.text}${a.reason ? `: ${a.reason}` : ''})`);
  const missing = unused.filter((a) => !a.reason && !a.isUnknown);
  const refused = unused.filter((a) => a.reason);
  const unknown = unused.filter((a) => a.isUnknown);
  return html`${missing.length ? html`<p class="str-message str-warning">${m.unused(texts(missing))}</p>` : nothing}
    ${refused.length ? html`<p class="str-message str-warning">${m.refused(texts(refused))}</p>` : nothing}
    ${unknown.length ? html`<p class="str-hint">${m.unknown(texts(unknown))}</p>` : nothing}`;
};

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
      ${renderUnused(unused, m)}
    </div>
    <div class="row">
      <button type="button" class="str-button str-filled" part="button primary" @click=${onDone}>
        ${m.done}
      </button>
    </div>`;
