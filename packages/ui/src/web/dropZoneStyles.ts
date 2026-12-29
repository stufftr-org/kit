/** Styles of <str-drop-zone> and <str-choice-list> */

import { css } from 'lit';

export const dropZoneStyles = css`
  :host {
    display: block;
  }
  .drop {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--str-space-2);
    padding: var(--str-space-4) var(--str-space-3);
    border: 2px dashed var(--str-color-outline-variant);
    border-radius: var(--str-radius-sm);
    color: var(--str-color-on-surface-variant);
    font-size: var(--str-text-sm);
    text-align: center;
  }
  :host([drop-over]) .drop {
    border-color: var(--str-color-primary);
    background: color-mix(in srgb, var(--str-color-primary) 6%, transparent);
  }
  .drop .str-icon {
    width: 2em;
    height: 2em;
    color: var(--str-color-primary);
  }
  input[type='file'] {
    display: none;
  }
`;

export const choiceListStyles = css`
  :host {
    display: block;
  }
  fieldset {
    margin: 0;
    padding: 0;
    border: 0;
  }
  legend {
    margin-bottom: var(--str-space-1);
    padding: 0;
    font-weight: 600;
  }
  .option {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 0 var(--str-space-2);
    padding: var(--str-space-1) var(--str-space-1);
    border-radius: var(--str-radius-sm);
    cursor: pointer;
  }
  .option:hover {
    background: var(--str-color-surface-container-low);
  }
  .option input {
    grid-row: span 2;
    align-self: start;
    margin: 0.2em 0 0;
  }
  .description,
  .hint {
    color: var(--str-color-on-surface-variant);
    font-size: var(--str-text-sm);
  }
  .hint {
    margin: var(--str-space-2) 0 0;
  }
`;
