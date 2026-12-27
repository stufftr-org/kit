/** The search field of <str-app-nav>, and what went wrong */

import { html, nothing, type TemplateResult } from 'lit';

export const searchField = (
  label: string,
  value: string,
  onInput: (value: string) => void
): TemplateResult => html`<input
  class="str-input grow"
  part="input"
  type="search"
  aria-label=${label}
  placeholder=${label}
  .value=${value}
  @input=${(e: Event) => onInput((e.target as HTMLInputElement).value)}
/>`;

export const problemLine = (problem: string): TemplateResult | typeof nothing =>
  problem
    ? html`<p class="str-message str-error" part="message" role="alert">${problem}</p>`
    : nothing;
