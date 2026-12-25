/** Styles of <str-section> */

import { css } from 'lit';

export const sectionStyles = css`
  :host {
    display: block;
    min-width: 0;
    scroll-margin-block-start: var(--str-space-4);
  }
  :host([hidden]),
  :host([nav]:not([active])) {
    display: none !important;
  }
  .heading {
    display: flex;
    align-items: center;
    gap: var(--str-space-2);
    margin-block: var(--str-space-4) var(--str-space-2);
    font-size: var(--str-text-lg);
    font-weight: 600;
    color: var(--str-color-on-surface);
  }
  /* Several things in a section stand below each other with the usual gap, in tabs and on a page (#691) */
  [part='content'] {
    display: flex;
    flex-direction: column;
    gap: var(--str-space-4);
  }
  /* A section inside another: a smaller heading */
  .heading:not(.level-2) {
    font-size: var(--str-text-md);
  }
`;
