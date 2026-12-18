import { css } from 'lit';

/** Styles of <str-field-frame> */
export const fieldFrameStyles = css`
  :host {
    display: block;
  }
  .choices {
    display: flex;
    flex-wrap: wrap;
    gap: var(--str-space-2);
  }
  .choice {
    display: inline-flex;
    align-items: center;
    gap: var(--str-space-1);
    font-size: var(--str-text-sm);
  }
`;
