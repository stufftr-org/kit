/** Styles of <str-store-settings> (colors from the --str-* tokens, light and dark) */

import { css } from 'lit';

export const storeSettingsStyles = css`
  :host {
    display: block;
    color: var(--str-color-on-surface);
  }
  .body,
  fieldset {
    display: grid;
    /* No wider than there is room: a fieldset grows with its content otherwise */
    grid-template-columns: minmax(0, 1fr);
    min-width: 0;
    gap: var(--str-space-3);
    justify-items: start;
  }
  fieldset {
    border: none;
    margin: 0;
    padding: 0;
    width: 100%;
  }
  p {
    margin: 0;
  }
  .note {
    font-size: var(--str-text-sm);
    color: var(--str-color-on-surface-variant);
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--str-space-1) var(--str-space-3);
    width: 100%;
  }
  /* On a phone the choice goes under its label */
  .row > [part='label'] {
    flex: 1 1 12rem;
    min-width: 0;
  }
  .row > .note,
  .sharing {
    flex-basis: 100%;
  }
  .sharing {
    display: flex;
    flex-wrap: wrap;
    gap: var(--str-space-1) var(--str-space-4);
  }
`;
