/** Styles of <str-dashboard-composer>: the editor and the preview in a split, a phone's tabs */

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
  /* Editor | preview, resized by the bar between them (UI finding 6 on #691) */
  .panels {
    min-height: 24rem;
  }

  /* The Elements/JSON switch on the first line, the editor or the JSON under it */
  .edit {
    display: grid;
    gap: var(--str-space-3);
    align-content: start;
    min-width: 0;
  }

  .toolbar {
    display: flex;
    align-items: center;
    gap: var(--str-space-2);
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

  .pointer {
    font-size: var(--str-text-xs);
    color: var(--str-color-on-surface-variant);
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
