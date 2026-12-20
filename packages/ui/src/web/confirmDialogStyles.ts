import { css } from 'lit';

const askDialogStyles = css`
  :host {
    display: contents;
  }
`;

/** Styles of <str-confirm-dialog> */
export const confirmDialogStyles = [
  askDialogStyles,
  css`
    .message {
      margin: 0 0 var(--str-space-3);
    }
  `,
];

/** Styles of <str-prompt-dialog> */
export const promptDialogStyles = [
  askDialogStyles,
  css`
    form {
      display: flex;
      flex-direction: column;
      gap: var(--str-space-3);
    }
  `,
];
