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
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: var(--str-space-1) var(--str-space-3);
    width: 100%;
  }
  .row > .note,
  .sharing {
    grid-column: 1 / -1;
  }
  .sharing {
    display: flex;
    flex-wrap: wrap;
    gap: var(--str-space-1) var(--str-space-4);
  }
`;
