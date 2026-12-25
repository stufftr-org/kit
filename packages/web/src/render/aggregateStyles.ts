/** Styles of <str-aggregate> (tokens only) */

import { css } from 'lit';

export const aggregateStyles = css`
  :host {
    display: block;
  }
  :host([hidden]) {
    display: none;
  }
  dl {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: var(--str-space-1) var(--str-space-3);
    margin: 0;
  }
  dt {
    color: var(--str-color-on-surface-variant);
  }
  dd {
    margin: 0;
    font-weight: 600;
  }
  dd ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
`;
