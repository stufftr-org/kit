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
  .note {
    font-size: var(--str-text-sm);
    color: var(--str-color-on-surface-variant);
  }
  summary {
    cursor: pointer;
  }
  .details {
    display: grid;
    gap: var(--str-space-1);
    margin: var(--str-space-2) 0 0;
    overflow-wrap: anywhere;
  }
  .details dt {
    font-size: var(--str-text-sm);
    color: var(--str-color-on-surface-variant);
    margin-top: var(--str-space-2);
  }
  .details dd {
    margin: 0;
  }
  .details .note {
    display: block;
  }
  label {
    display: flex;
    flex-direction: column;
    gap: var(--str-space-1);
  }
`;
