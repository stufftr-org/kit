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
  .issues {
    display: flex;
    flex-direction: column;
    gap: var(--str-space-2);
  }
  .confirm-actions {
    display: flex;
    justify-content: flex-end;
    gap: var(--str-space-2);
    margin-top: var(--str-space-3);
  }
`;
