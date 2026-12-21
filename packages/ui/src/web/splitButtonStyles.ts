/** Styles of <str-split-button>: the action and its ▾ joined into one button */

import { css } from 'lit';

export const splitButtonStyles = css`
  :host {
    display: inline-flex;
    align-items: stretch;
  }
  .action {
    border-start-end-radius: 0;
    border-end-end-radius: 0;
  }
  str-menu-button::part(button) {
    block-size: 100%;
    border-start-start-radius: 0;
    border-end-start-radius: 0;
    border-inline-start: 1px solid var(--str-color-outline-variant);
    background: var(--str-color-primary);
    color: var(--str-color-on-primary);
  }
  :host([disabled]) str-menu-button::part(button) {
    opacity: 0.6;
  }
`;
