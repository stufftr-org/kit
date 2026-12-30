/** Styles of <str-section-menu> */

import { css } from 'lit';

export const sectionMenuStyles = css`
  :host {
    display: grid;
    grid-template-columns: minmax(10rem, 16rem) minmax(0, 1fr);
    gap: var(--str-space-4);
    min-width: 0;
  }
  :host([no-nav]) {
    grid-template-columns: minmax(0, 1fr);
  }
  nav {
    min-width: 0;
  }
  nav .str-list-item {
    border-top: 0;
    border-radius: var(--str-radius-md);
  }
  .icon {
    display: inline-flex;
  }
  .content {
    min-width: 0;
  }
  @media (max-width: 40rem) {
    :host {
      grid-template-columns: minmax(0, 1fr);
    }
  }
`;
