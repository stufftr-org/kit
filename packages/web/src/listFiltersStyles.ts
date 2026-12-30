/** Styles of <str-list-filters> (tokens only) */

import { css } from 'lit';

export const listFiltersStyles = css`
  :host {
    display: block;
  }
  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--str-space-2);
    margin-block-end: var(--str-space-3);
  }
  /* What belongs together: "(a and b) or c" */
  .all {
    padding: var(--str-space-1) var(--str-space-2);
    border: 1px dashed var(--str-color-outline-variant);
    border-radius: var(--str-radius);
  }
  details {
    flex-basis: 100%;
    color: var(--str-color-on-surface-variant);
  }
  summary {
    cursor: pointer;
  }
  .filter,
  .add {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--str-space-2);
  }
  .add .str-input,
  select {
    flex: 0 1 auto;
    width: auto;
    max-width: 100%;
  }
`;
