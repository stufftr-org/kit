import { css } from 'lit';

export const composerStyle = css`
  /* <str-completing-textarea>: suggestions while typing, e.g. @mentions */
  .completing {
    position: relative;
  }

  .completions {
    position: absolute;
    z-index: 20;
    left: 0;
    right: 0;
    top: calc(100% + 0.25rem);
    margin: 0;
    padding: 0.25rem;
    list-style: none;
    background: var(--str-color-surface-container-lowest);
    border: 1px solid var(--str-color-outline-variant);
    border-radius: var(--str-radius-sm);
    box-shadow: 0 4px 16px color-mix(in srgb, var(--str-color-shadow) 12%, transparent);
  }

  .completions [role='option'] {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.375rem 0.5rem;
    border-radius: var(--str-radius-sm);
    cursor: pointer;
    color: var(--str-color-on-surface);
  }

  .completions [role='option'].str-active {
    background: var(--str-color-primary-container);
  }

  .completions img,
  .completions .no-image {
    width: 1.5rem;
    height: 1.5rem;
    border-radius: 50%;
    object-fit: cover;
    background: var(--str-color-surface-container-highest);
    flex: none;
  }

  .completions .detail {
    color: var(--str-color-on-surface-variant);
    font-size: var(--str-text-sm);
  }

  /* Long names and details on one line, cut with … */
  .completions .label,
  .completions .detail {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .completions .detail {
    flex: 1;
  }

  /* Searching, nothing found, or whom the mention at the caret names */
  .completions.note {
    padding: 0.375rem 0.75rem;
    color: var(--str-color-on-surface-variant);
    font-size: var(--str-text-sm);
  }

  .completions.mention-note {
    right: auto;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .composer-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: var(--str-space-2);
    margin-bottom: var(--str-space-4);
  }

  .composer-header > div {
    display: flex;
    flex-direction: column;
    gap: var(--str-space-1);
  }

  .str-message {
    margin-top: var(--str-space-2);
  }

  .composer-actions {
    margin-top: var(--str-space-4);
  }

  .send-at {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    margin-top: 1rem;
    font-size: var(--str-text-md);
  }

  .hidden-field-errors {
    margin-bottom: var(--str-space-4);
  }

  .hidden-field-errors-title {
    font-weight: 600;
    margin-bottom: 0.4rem;
  }

  .hidden-field-errors ul {
    margin: 0;
    padding-left: 1rem;
  }

  .hidden-field-errors li {
    margin: 0.15rem 0;
  }

  .field-readonly {
    opacity: 0.75;
    pointer-events: none;
  }

  .readonly-value {
    font-size: var(--str-text-md);
    color: var(--str-color-on-surface-variant);
  }

  .expandable-field {
    margin-top: 0.5rem;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .expand-chevron {
    font-size: var(--str-text-xs);
    opacity: 0.7;
  }

  .upload-status {
    font-size: var(--str-text-sm);
    color: var(--str-color-on-surface-variant);
    padding: 0.25rem 0;
    animation: pulse 1s infinite alternate;
  }

  @keyframes pulse {
    from { opacity: 1; }
    to { opacity: 0.5; }
  }

  /* Attached plugins' buttons under a text field, e.g. Add media */
  .field-toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.375rem;
    margin-top: 0.375rem;
  }
`;
