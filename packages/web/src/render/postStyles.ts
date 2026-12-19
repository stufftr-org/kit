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
`;
