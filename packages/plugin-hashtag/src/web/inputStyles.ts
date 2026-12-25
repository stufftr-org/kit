/**
 * Styles of <str-hashtag-input> (colors from the --str-* tokens, light and dark)
 */

import { css } from 'lit';

export const hashtagInputStyles = css`
  :host {
    display: block;
  }
  .container {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  /* Looks like str-input, with chips inside */
  .chip-box {
    display: flex;
    flex-wrap: wrap;
    gap: var(--str-space-2);
    align-items: center;
    min-height: 2.75em;
    padding: var(--str-space-1) var(--str-space-2);
    border: 1px solid var(--str-color-outline);
    border-radius: var(--str-radius-xs);
    background: var(--str-color-surface-container-lowest);
    cursor: text;
  }
  .chip-box:focus-within {
    border-color: var(--str-color-primary);
    box-shadow: inset 0 0 0 1px var(--str-color-primary);
  }

  .chip::part(chip) {
    border-color: transparent;
    background: var(--str-color-tertiary-container);
    color: var(--str-color-on-tertiary-container);
  }

  .inline-input {
    flex: 1;
    min-width: 100px;
    padding: 0.2rem;
    border: none;
    outline: none;
    background: transparent;
    color: inherit;
    font: inherit;
  }

  .suggestions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem;
  }

`;
