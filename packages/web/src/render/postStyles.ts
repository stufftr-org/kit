/** Styles of <str-post-form> (tokens only) */

import { css } from 'lit';

export const postStyles = css`
  :host {
    display: block;
  }
  .post {
    display: flex;
    flex-direction: column;
    gap: var(--str-space-3);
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
    flex: 1;
  }
  /* "Publish at" (a timed post) */
  .send-at {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--str-space-2);
    font-size: var(--str-text-md);
  }
`;
