/**
 * @stufftr/web - Styles of <str-post-menu> and its dialogs
 */

import { css } from 'lit';

export const postMenuStyles = css`
  :host {
    position: relative;
    display: inline-block;
    font-size: var(--str-text-sm);
  }
  .item-dialog::part(dialog),
  .raw-dialog::part(dialog) {
    width: min(48rem, calc(100vw - 2 * var(--str-space-4)));
  }
`;
