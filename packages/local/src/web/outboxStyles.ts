/** Styles of <str-post-outbox> (colors from the --str-* tokens, light and dark) */

import { css } from 'lit';

export const outboxStyles = css`
  :host {
    display: block;
    font-size: var(--str-text-md);
    color: var(--str-color-on-surface);
  }
  .head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    margin-bottom: 0.5rem;
  }

  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li {
    align-items: flex-start;
    padding-inline: 0;
  }
  .thumb {
    width: 3rem;
    height: 3rem;
    flex: none;
    object-fit: cover;
    border-radius: var(--str-radius-xs);
    background: var(--str-color-surface-container);
  }
  .body {
    flex: 1;
    min-width: 0;
  }
  .title {
    font-weight: 500;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--str-space-1) var(--str-space-2);
    color: var(--str-color-on-surface-variant);
    font-size: var(--str-text-sm);
  }
  .late {
    color: var(--str-color-error);
  }
  .preview {
    margin-top: var(--str-space-2);
  }
  .preview > summary {
    width: max-content;
    cursor: pointer;
    color: var(--str-color-primary);
    font-size: var(--str-text-sm);
  }
  .actions {
    margin-top: var(--str-space-2);
  }
`;
