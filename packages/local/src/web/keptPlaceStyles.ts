/** Styles of <str-kept-place>: a small line, like a post's "Publish to" */

import { css } from 'lit';

export const keptPlaceStyles = css`
  :host {
    display: block;
  }
  .place {
    display: flex;
    align-items: center;
    gap: var(--str-space-2);
    font-size: var(--str-text-sm);
    color: var(--str-color-on-surface-variant);
  }
  select {
    inline-size: auto;
  }
`;
