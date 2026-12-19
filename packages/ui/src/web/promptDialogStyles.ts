import { css } from 'lit';

/** Styles of <str-prompt-dialog> */
export const promptDialogStyles = css`
  :host {
    display: contents;
  }
  form {
    display: flex;
    flex-direction: column;
    gap: var(--str-space-3);
  }
`;
