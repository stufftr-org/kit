/** Styles of <str-render>: its elements stack with the theme's spacing */

import { css } from 'lit';

export const renderStyles = css`
  :host {
    display: block;
  }
  .body {
    display: flex;
    flex-direction: column;
    gap: var(--str-space-3);
  }
  .issues,
  .relays-ask {
    display: flex;
    align-items: flex-start;
    flex-direction: column;
    gap: var(--str-space-2);
  }
`;
