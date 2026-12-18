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
  .str-chip button {
    margin-inline-start: var(--str-space-1);
  }
  form {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--str-space-2);
  }
`;
