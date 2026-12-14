import { css } from 'lit';

export const aiFillStyles = css`
  :host {
    display: block;
  }
  form {
    display: grid;
    gap: var(--str-space-3);
  }
  textarea {
    min-height: 8em;
  }
  .row {
    display: flex;
    gap: var(--str-space-2);
    align-items: center;
    flex-wrap: wrap;
  }
`;
