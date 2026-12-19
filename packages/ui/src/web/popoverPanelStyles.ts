import { css } from 'lit';

/**
 * Styles of <str-popover-panel>: hidden while closed, and in the top layer placed against the
 * window (its place is set inline). Its look (surface, padding, width) is the caller's.
 */
export const popoverPanelStyles = css`
  :host(:not([open])) {
    display: none !important;
  }

  :host([popover]) {
    position: fixed;
    inset: auto;
    margin: 0;
    overflow: auto;
  }
`;
