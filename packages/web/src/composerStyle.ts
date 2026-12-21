import { css } from 'lit';

/** Styles of a field frame's text with suggestions (`<str-completing-textarea>`, light DOM) and its toolbar */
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





  /* The buttons of the fields attached to a text field, e.g. Add media, above it */
  .field-toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--str-space-1);
  }
`;
