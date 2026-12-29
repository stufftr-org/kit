/** Styles of <str-post> (tokens only) */

import { css } from 'lit';

export const postStyles = css`
  :host {
    display: block;
  }
  .post {
    display: flex;
    flex-direction: column;
    gap: var(--str-space-3);
    position: relative;
  }
  /* The ⋯ menu keeps the top right corner; the first field wraps before it (#691) */
  .corner {
    position: absolute;
    inset-block-start: 0;
    inset-inline-end: 0;
    z-index: 1;
  }
  .has-menu ::slotted(:first-child) {
    --str-corner-space: calc(var(--str-space-8) + var(--str-space-2));
  }
  .post-json {
    display: grid;
    gap: var(--str-space-2);
  }
  .has-menu > .post-json {
    padding-inline-end: calc(var(--str-space-8) + var(--str-space-2));
  }
  .actions {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: var(--str-space-3);
    flex-wrap: wrap;
  }
  /* "Publish as" on its own line above Publish (#691 finding 8) */
  .actions .publish-format-panel {
    flex-basis: 100%;
    align-items: flex-end;
    margin: 0;
  }
  .actions .str-message {
    margin: 0;
    /* On its own line where there's no room to read it beside the button */
    flex: 1 1 20rem;
  }
  /* "Publish at" (a timed post) */
  .send-at {
    flex-basis: 100%;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--str-space-2);
    font-size: var(--str-text-md);
  }
  /* Its remove button beside it, also on a phone */
  .send-at .str-input {
    flex: 0 1 16rem;
    width: auto;
    min-width: 0;
  }
  .send-at label,
  .send-at .str-hint {
    flex-basis: 100%;
  }
`;
