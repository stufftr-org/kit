import { css } from 'lit';

/** Styles of <str-kept-data> */
export const keptDataStyles = css`
  :host {
    display: block;
  }
  fieldset {
    display: flex;
    flex-direction: column;
    gap: var(--str-space-2);
    margin: 0;
    padding: 0;
    border: 0;
  }
  legend {
    margin-bottom: var(--str-space-1);
    padding: 0;
    font-weight: 600;
  }
  .place {
    color: var(--str-color-on-surface-variant);
    font-size: var(--str-text-sm);
  }
`;
