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
