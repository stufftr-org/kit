import { css } from 'lit';
import { composerStyle } from '../composerStyle';

/** Styles of <str-field-frame> */
export const fieldFrameStyles = [
  composerStyle,
  css`
  :host {
    display: block;
  }
  /* In view mode: empty while its post hides empty fields, or named in its post's hideFields */
  :host([omitted]) {
    display: none;
  }
  /* A yes/no field's box at the start of its row, not stretched to the middle */
  input[type='checkbox'] {
    align-self: flex-start;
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
`,
];
