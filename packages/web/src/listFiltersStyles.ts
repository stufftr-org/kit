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
  /* One filter needs no line of its own: its chips flow with the rest */
  .only {
    display: contents;
  }
  .line {
    flex-basis: 100%;
  }
  details {
    flex-basis: 100%;
    color: var(--str-color-on-surface-variant);
  }
  summary {
    cursor: pointer;
  }
  .line,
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
