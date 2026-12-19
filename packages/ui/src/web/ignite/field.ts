/** What the wrapped form controls share: the text under them and their own styles */

import { css, html, nothing } from 'lit';

export const fieldStyles = css`
  :host {
    display: block;
    min-width: 0;
  }
  .str-field-error,
  .str-hint {
    font-size: var(--str-text-sm);
  }
`;

/** The error, else the hint, under a control */
export const renderFieldText = (field: { error: string; hint: string }, slot?: string) => {
  if (field.error) {
    return html`<span slot=${slot ?? nothing} class="str-field-error" part="error">${field.error}</span>`;
  }
  return field.hint
    ? html`<span slot=${slot ?? nothing} class="str-hint" part="hint">${field.hint}</span>`
    : nothing;
};
