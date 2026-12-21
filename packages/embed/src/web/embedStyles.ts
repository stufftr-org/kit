/** Styles of <str-post-embed> (from the --str-* tokens, light and dark) */

import { css } from 'lit';

export const embedStyles = css`
  :host {
    display: block;
    color: var(--str-color-on-surface);
  }
  .body,
  .group {
    display: grid;
    gap: var(--str-space-3);
  }
  .group {
    border: none;
    margin: 0;
    padding: 0;
  }
  .url {
    overflow-wrap: anywhere;
    color: var(--str-color-primary);
  }
`;
