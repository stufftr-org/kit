/** Styles of <str-dashboard-composer>: the JSON beside its preview, below it when narrow */

import { css } from 'lit';

export const dashboardComposerStyles = css`
  :host {
    display: block;
    container-type: inline-size;
  }

  .composer {
    display: grid;
    gap: var(--str-space-4);
    grid-template-columns: minmax(0, 1fr);
  }

  @container (min-width: 56rem) {
    .composer {
      grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
    }
  }

  textarea {
    min-height: 24rem;
    resize: vertical;
    font-family: ui-monospace, monospace;
    font-size: var(--str-text-sm);
    white-space: pre;
    overflow-x: auto;
  }

  ul {
    margin: var(--str-space-1) 0 0;
    padding-inline-start: var(--str-space-4);
    overflow-wrap: anywhere;
  }

  .actions {
    display: flex;
    gap: var(--str-space-2);
  }

  .outdated {
    grid-column: 1 / -1;
    display: grid;
    gap: var(--str-space-2);
  }

  .outdated .str-message {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--str-space-2);
  }

  h3 {
    margin: 0 0 var(--str-space-2);
  }
`;
