/** Styles of <str-post-sync> (colors from the --str-* tokens, light and dark) */

import { css } from 'lit';

export const syncStyles = css`
  :host {
    display: block;
    font-size: var(--str-text-md);
    color: var(--str-color-on-surface);
  }
  .body {
    display: flex;
    flex-direction: column;
    gap: var(--str-space-2);
  }
  summary {
    cursor: pointer;
  }
  label {
    display: flex;
    flex-direction: column;
    gap: var(--str-space-1);
  }
`;
