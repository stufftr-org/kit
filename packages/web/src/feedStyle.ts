import { css } from 'lit';

export const feedStyle = css`

  .event-item {
    margin-bottom: 0.75rem;
  }

  .event-actions {
    margin: var(--str-space-3) 0 var(--str-space-2);
  }

  .reaction-summary,
  .reply-list {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .reaction-summary {
    margin: 0.5rem 0 0.75rem;
    flex-direction: row;
    flex-wrap: wrap;
  }

  .reaction-authors {
    margin-left: 0.15rem;
    font-size: var(--str-text-xs);
    opacity: 0.9;
    max-width: 280px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .reply-list {
    margin-top: 0.75rem;
    padding-top: 0.75rem;
    border-top: 1px solid var(--str-color-outline-variant);
  }

  .reply-header {
    font-size: var(--str-text-sm);
    font-weight: 600;
    color: var(--str-color-on-surface-variant);
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  .reply-composer {
    margin-top: 0.75rem;
  }

  .drafts {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--str-space-3);
    margin-bottom: var(--str-space-3);
  }

  .drafts > str-post-draft {
    align-self: stretch;
  }

  .status {
    margin-bottom: var(--str-space-4);
  }

`;
