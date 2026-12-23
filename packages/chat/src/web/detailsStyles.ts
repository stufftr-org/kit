import { css } from 'lit';

/** Styles of `<str-chat-details>` (tokens only) */
export const detailsStyles = css`
  .content {
    display: flex;
    flex-direction: column;
    gap: var(--str-space-3);
    padding-bottom: var(--str-space-6);
  }
  /* In view wherever the row that failed is */
  .error {
    position: sticky;
    top: 0;
    z-index: 1;
  }
  .top {
    display: flex;
    align-items: center;
    gap: var(--str-space-3);
  }
  .top .str-avatar {
    width: 3.5rem;
    height: 3.5rem;
    font-size: var(--str-text-lg);
  }
  .names {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .name {
    font-size: var(--str-text-lg);
    font-weight: 600;
  }
  .label {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .value {
    max-width: 50%;
    overflow: hidden;
    color: var(--str-color-on-surface-variant);
    font-size: var(--str-text-sm);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  /* A row's text lines up with the text around it */
  .str-list-item {
    padding-inline: 0;
  }
  .danger {
    color: var(--str-color-error);
  }
`;
