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
    flex-direction: column;
    gap: var(--str-space-2);
  }
  .relay-ask {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--str-space-2);
    margin: 0;
  }
  .relay {
    flex: 1 1 12rem;
    overflow-wrap: anywhere;
  }
  .relay-answers {
    display: flex;
    gap: var(--str-space-2);
  }
`;
